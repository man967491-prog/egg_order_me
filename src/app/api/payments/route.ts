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
  const idempotencyKey = req.headers.get('idempotency-key') || undefined;
  if (amount.lte(0) || amount.gt('9999999999.99')) return NextResponse.json({ error: 'Enter a payment amount greater than zero.' }, { status: 400 });
  if (idempotencyKey) {
    const previous = await db.payment.findOne({ userId: actor!.id, idempotencyKey }).lean();
    if (previous) return NextResponse.json({ row: { ...previous, id: previous._id, amount: String(previous.amount) } });
  }
  try {
    const row = await withTransaction(async session => {
      // Serialize manual notices with UPI intent creation and calculate the
      // remaining amount using integer-backed Money values.
      await db.user.updateOne({ _id: actor!.id }, { $inc: { ledgerVersion: 1 } }, { session });
      const totals = await paymentTotals(actor!.id, session);
      const activeIntents = await db.upiPaymentIntent.find({ userId: actor!.id, status: 'INITIATED', expiresAt: { $gt: new Date() } }).session(session).lean();
      const reserved = activeIntents.reduce((sum, intent) => sum.plus(String(intent.amount)), totals.pendingNotices);
      if (amount.gt(totals.pending.minus(reserved))) throw new Error('OVERPAY');
      const [payment] = await db.payment.create([{ userId: actor!.id, amount: amount.toFixed(), paymentDate: new Date(data.paymentDate), paymentMethod: data.paymentMethod, referenceNumber: data.referenceNumber || null, notes: data.notes || null, status: 'PENDING', idempotencyKey, submittedById: actor!.id }], { session });
      await log(session, actor!.id, 'PAYMENT_SUBMITTED', 'Payment', payment.id, { amount: amount.toFixed(), paymentMethod: data.paymentMethod });
      return payment;
    });
    return NextResponse.json({ row: { ...row.toObject(), id: row.id, amount: String(row.amount) } }, { status: 201 });
  } catch (e) {
    const error = e instanceof Error ? e : new Error('Unknown payment notification failure.');
    const code = typeof e === 'object' && e !== null && 'code' in e ? Number((e as { code?: unknown }).code) : undefined;
    if (idempotencyKey && code === 11000) {
      const previous = await db.payment.findOne({ userId: actor!.id, idempotencyKey }).lean();
      if (previous) return NextResponse.json({ row: { ...previous, id: previous._id, amount: String(previous.amount) } });
    }
    if (error.message === 'OVERPAY') return NextResponse.json({ error: 'The notification exceeds your outstanding balance.' }, { status: 409 });
    const transactionUnsupported = code === 20 || /transaction numbers are only allowed|does not support retryable writes/i.test(error.message);
    const safeMessage = error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s'"`]+/gi, '[database connection redacted]').slice(0, 240);
    console.error('[api/payments] notification write failed', { name: error.name, code, message: safeMessage });
    const responseMessage = transactionUnsupported
      ? 'The database must support transactions to save payment notifications. Configure MongoDB as a replica set or use Atlas.'
      : 'Could not submit payment notification. Please try again.';
    return NextResponse.json({ error: responseMessage }, { status: transactionUnsupported ? 503 : 500 });
  }
}
