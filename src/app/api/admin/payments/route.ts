import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, withTransaction } from '@/lib/db';
import { requireActor, originGuard } from '@/lib/auth';
import { paymentTotals, log, Money } from '@/lib/ledger';

const form = z.object({ userId: z.string().min(1), amount: z.string().max(13).regex(/^\d+(\.\d{1,2})?$/), paymentDate: z.string().datetime().optional(), paymentMethod: z.string().trim().max(60).optional(), referenceNumber: z.string().trim().max(120).optional(), notes: z.string().trim().max(500).optional() });

export async function GET(req: NextRequest) {
  const { response } = await requireActor('ADMIN'); if (response) return response;
  const params = req.nextUrl.searchParams;
  const filter: Record<string, unknown> = {};
  if (params.get('userId')) filter.userId = params.get('userId');
  const requestedStatus = params.get('status');
  if (requestedStatus === 'VERIFIED') filter.$or = [{ status: 'VERIFIED' }, { status: { $exists: false } }];
  else if (['PENDING','REJECTED'].includes(requestedStatus ?? '')) filter.status = requestedStatus;
  const from = params.get('from'), to = params.get('to');
  if (from || to) filter.paymentDate = { ...(from ? { $gte: new Date(from) } : {}), ...(to ? { $lte: new Date(to) } : {}) };
  const rows = await db.payment.find(filter).sort({ paymentDate: -1 }).limit(500).populate('userId','fullName username').populate('recordedById','fullName').populate('submittedById','fullName').populate('verifiedById','fullName').lean();
  const ids = await db.user.find({ role: 'USER' }).select('_id').lean();
  const totals = await Promise.all(ids.map(async u => ({ userId: u._id, ...await paymentTotals(u._id) })));
  return NextResponse.json({ rows: rows.map(({ userId, recordedById, submittedById, verifiedById, ...r }) => ({ ...r, id: r._id, amount: String(r.amount), status: r.status ?? 'VERIFIED', user: userId, recordedBy: recordedById, submittedBy: submittedById, verifiedBy: verifiedById })), totals });
}

// Admin-entered receipts are verified at entry because the administrator is recording the receipt.
export async function POST(req: NextRequest) {
  const g = await originGuard(); if (g) return g;
  const { actor, response } = await requireActor('ADMIN'); if (response) return response;
  let d; try { d = form.parse(await req.json()); } catch { return NextResponse.json({ error: 'Enter valid payment details.' }, { status: 400 }); }
  try {
    const row = await withTransaction(async session => {
      await db.user.updateOne({ _id: d.userId }, { $inc: { ledgerVersion: 1 } }, { session });
      const u = await db.user.findById(d.userId).session(session).lean(); if (!u || u.role !== 'USER') throw new Error('BAD_USER');
      const totals = await paymentTotals(d.userId, session), amount = new Money(d.amount);
      if (amount.lte(0) || amount.gt('9999999999.99') || amount.plus(totals.paid).gt(totals.owed)) throw new Error('OVERPAY');
      const [created] = await db.payment.create([{ userId: d.userId, amount: amount.toFixed(), paymentDate: d.paymentDate ? new Date(d.paymentDate) : new Date(), paymentMethod: d.paymentMethod || null, referenceNumber: d.referenceNumber || null, notes: d.notes || null, status: 'VERIFIED', idempotencyKey: req.headers.get('idempotency-key') || undefined, verifiedById: actor!.id, verifiedAt: new Date(), recordedById: actor!.id }], { session });
      await log(session, actor!.id, 'PAYMENT_RECORDED', 'Payment', created.id, { userId: d.userId, amount: amount.toFixed(), status: 'VERIFIED' }); return created;
    });
    return NextResponse.json({ row: { ...row.toObject(), id: row.id, amount: String(row.amount), status: row.status } }, { status: 201 });
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    return NextResponse.json({ error: m === 'OVERPAY' ? 'Payment exceeds the outstanding balance.' : 'Could not record payment.' }, { status: m === 'OVERPAY' ? 409 : 400 });
  }
}
