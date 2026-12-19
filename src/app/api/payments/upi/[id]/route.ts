import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, withTransaction } from '@/lib/db';
import { requireActor, originGuard } from '@/lib/auth';
import { log, paymentTotals, Money } from '@/lib/ledger';

const schema = z.object({ utr: z.string().trim().min(6).max(30).regex(/^[A-Za-z0-9/-]+$/) });
const normalizeUtr = (value: string) => value.trim().toUpperCase();
const hashUtr = (value: string) => createHash('sha256').update(normalizeUtr(value)).digest('hex');

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await originGuard(); if (guard) return guard;
  const { actor, response } = await requireActor('USER');
  if (response) return response;
  let data;
  try { data = schema.parse(await req.json()); }
  catch { return NextResponse.json({ error: 'Enter a valid UTR or bank transaction reference.' }, { status: 400 }); }
  const { id } = await params;
  const utr = normalizeUtr(data.utr);
  const utrHash = hashUtr(utr);

  try {
    const payment = await withTransaction(async session => {
      const intent = await db.upiPaymentIntent.findOne({ _id: id, userId: actor!.id }).session(session).lean();
      if (!intent) throw new Error('NOT_FOUND');
      if (intent.status === 'SUBMITTED' && intent.paymentId) {
        const existing = await db.payment.findById(intent.paymentId).session(session).lean();
        if (existing) return existing;
      }
      if (intent.status !== 'INITIATED' || intent.expiresAt <= new Date()) throw new Error('EXPIRED');
      const totals = await paymentTotals(actor!.id, session);
      const otherIntents = await db.upiPaymentIntent.find({ userId: actor!.id, _id: { $ne: id }, status: 'INITIATED', expiresAt: { $gt: new Date() } }).session(session).lean();
      const otherReserved = otherIntents.reduce((sum, active) => sum.plus(String(active.amount)), totals.pendingNotices);
      if (new Money(String(intent.amount)).gt(totals.pending.minus(otherReserved))) throw new Error('BALANCE_CHANGED');
      const duplicate = await db.payment.findOne({ upiUtrHash: utrHash }).session(session).lean();
      if (duplicate) throw new Error('DUPLICATE_UTR');

      const [created] = await db.payment.create([{
        userId: actor!.id,
        amount: String(intent.amount),
        paymentDate: new Date(),
        paymentMethod: 'UPI',
        referenceNumber: utr,
        upiUtrHash: utrHash,
        upiIntentId: intent._id,
        notes: `UPI reference ${intent.transactionRef}`,
        status: 'PENDING',
        submittedById: actor!.id,
      }], { session });
      const update = await db.upiPaymentIntent.updateOne({ _id: id, status: 'INITIATED' }, { $set: { status: 'SUBMITTED', paymentId: created.id } }, { session });
      if (update.modifiedCount !== 1) throw new Error('EXPIRED');
      await db.user.updateOne({ _id: actor!.id }, { $inc: { ledgerVersion: 1 } }, { session });
      await log(session, actor!.id, 'UPI_PAYMENT_SUBMITTED', 'Payment', created.id, { amount: String(intent.amount), transactionRef: intent.transactionRef, utrSubmitted: true });
      return created;
    });
    return NextResponse.json({ payment: { id: payment._id, amount: String(payment.amount), status: payment.status ?? 'PENDING', referenceNumber: payment.referenceNumber } }, { status: 201 });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    const code = typeof error === 'object' && error !== null && 'code' in error ? Number((error as { code?: unknown }).code) : undefined;
    if (code === 11000) return NextResponse.json({ error: 'This UTR or payment attempt has already been submitted.' }, { status: 409 });
    if (reason === 'NOT_FOUND') return NextResponse.json({ error: 'UPI payment request not found.' }, { status: 404 });
    if (reason === 'EXPIRED') return NextResponse.json({ error: 'This UPI payment request expired. Start a new payment.' }, { status: 409 });
    if (reason === 'BALANCE_CHANGED') return NextResponse.json({ error: 'Your remaining balance changed. Contact staff before submitting this UPI payment.' }, { status: 409 });
    if (reason === 'DUPLICATE_UTR') return NextResponse.json({ error: 'This UTR has already been submitted.' }, { status: 409 });
    console.error('[api/payments/upi] UTR submission failed', { name: error instanceof Error ? error.name : 'Error', code });
    return NextResponse.json({ error: 'Could not submit the payment for verification.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await originGuard(); if (guard) return guard;
  const { actor, response } = await requireActor('USER');
  if (response) return response;
  const { id } = await params;
  const result = await withTransaction(async session => {
    const update = await db.upiPaymentIntent.updateOne({ _id: id, userId: actor!.id, status: 'INITIATED' }, { $set: { status: 'EXPIRED' } }, { session });
    if (update.modifiedCount === 1) await log(session, actor!.id, 'UPI_PAYMENT_CANCELLED', 'UpiPaymentIntent', id, {});
    return update.modifiedCount;
  });
  return result ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'This UPI payment can no longer be cancelled.' }, { status: 409 });
}
