import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, withTransaction } from '@/lib/db';
import { requireActor, originGuard } from '@/lib/auth';
import { log, Money, paymentTotals } from '@/lib/ledger';

const form = z.object({ amount: z.string().max(13).regex(/^\d+(\.\d{1,2})?$/), paymentDate: z.string().datetime(), paymentMethod: z.string().trim().min(1).max(60), referenceNumber: z.string().trim().max(120).optional(), notes: z.string().trim().max(500).optional() });

export async function POST(req: NextRequest) {
  const guard = await originGuard(); if (guard) return guard;
  const { actor, response } = await requireActor('USER'); if (response) return response;
  let data; try { data = form.parse(await req.json()); } catch { return NextResponse.json({ error: 'Enter a valid amount, date, and payment method.' }, { status: 400 }); }
  const amount = new Money(data.amount);
  if (amount.lte(0) || amount.gt('9999999999.99')) return NextResponse.json({ error: 'Enter a payment amount greater than zero.' }, { status: 400 });
  try {
    const row = await withTransaction(async session => {
      const totals = await paymentTotals(actor!.id, session);
      if (amount.gt(totals.pending.minus(totals.pendingNotices))) throw new Error('OVERPAY');
      const [payment] = await db.payment.create([{ userId: actor!.id, amount: amount.toFixed(), paymentDate: new Date(data.paymentDate), paymentMethod: data.paymentMethod, referenceNumber: data.referenceNumber || null, notes: data.notes || null, status: 'PENDING', idempotencyKey: req.headers.get('idempotency-key') || undefined, submittedById: actor!.id }], { session });
      await log(session, actor!.id, 'PAYMENT_SUBMITTED', 'Payment', payment.id, { amount: amount.toFixed(), paymentMethod: data.paymentMethod });
      return payment;
    });
    return NextResponse.json({ row: { ...row.toObject(), id: row.id, amount: String(row.amount) } }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error && e.message === 'OVERPAY' ? 'The notification exceeds your outstanding balance.' : 'Could not submit payment notification.' }, { status: e instanceof Error && e.message === 'OVERPAY' ? 409 : 400 });
  }
}
