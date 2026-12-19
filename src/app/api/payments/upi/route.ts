import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db, withTransaction } from '@/lib/db';
import { requireActor, originGuard } from '@/lib/auth';
import { log, paymentTotals } from '@/lib/ledger';

function upiUrl(vpa: string, name: string, amount: string, reference: string) {
  const query = new URLSearchParams({
    pa: vpa,
    pn: name,
    am: amount,
    cu: 'INR',
    tr: reference,
    tn: `EggTrack payment ${reference}`,
  });
  return `upi://pay?${query.toString()}`;
}

export async function POST(req: NextRequest) {
  const guard = await originGuard(); if (guard) return guard;
  const { actor, response } = await requireActor('USER');
  if (response) return response;
  const idempotencyKey = req.headers.get('idempotency-key') || undefined;

  try {
    const result = await withTransaction(async session => {
      if (idempotencyKey) {
        const previous = await db.upiPaymentIntent.findOne({ userId: actor!.id, idempotencyKey, status: 'INITIATED', expiresAt: { $gt: new Date() } }).session(session).lean();
        if (previous) return previous;
      }

      // Serialize intent creation for this user and derive the payable amount
      // from the ledger, never from request JSON.
      await db.user.updateOne({ _id: actor!.id }, { $inc: { ledgerVersion: 1 } }, { session });
      const settings = await db.upiSettings.findById('upi').session(session).lean();
      if (!settings) throw new Error('UPI_NOT_CONFIGURED');
      const totals = await paymentTotals(actor!.id, session);
      const openIntents = await db.upiPaymentIntent.find({ userId: actor!.id, status: 'INITIATED', expiresAt: { $gt: new Date() } }).session(session).lean();
      const alreadyReserved = openIntents.reduce((sum, intent) => sum.plus(String(intent.amount)), totals.pendingNotices);
      const payable = totals.pending.minus(alreadyReserved);
      if (payable.lte(0)) throw new Error('NO_BALANCE');

      const amount = payable.toFixed();
      const transactionRef = `YOY${Date.now().toString(36).toUpperCase()}${randomBytes(12).toString('hex').toUpperCase()}`;
      const [intent] = await db.upiPaymentIntent.create([{
        userId: actor!.id,
        amount,
        vpa: settings.vpa,
        merchantName: settings.merchantName,
        receiverMobile: settings.receiverMobile ?? undefined,
        transactionRef,
        idempotencyKey,
        expiresAt: new Date(Date.now() + 30 * 60_000),
      }], { session });
      await log(session, actor!.id, 'UPI_PAYMENT_INITIATED', 'UpiPaymentIntent', intent.id, { amount, transactionRef });
      return intent.toObject();
    });

    const amount = String(result.amount);
    const paymentUri = upiUrl(result.vpa, result.merchantName, amount, result.transactionRef);
    return NextResponse.json({
      intentId: result._id,
      amount,
      vpa: result.vpa,
      merchantName: result.merchantName,
      receiverMobile: result.receiverMobile ?? null,
      transactionRef: result.transactionRef,
      expiresAt: result.expiresAt,
      paymentUri,
    }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'UPI_NOT_CONFIGURED') return NextResponse.json({ error: 'UPI payment is not configured yet. Contact the administrator.' }, { status: 503 });
    if (message === 'NO_BALANCE') return NextResponse.json({ error: 'There is no remaining balance available to pay.' }, { status: 409 });
    console.error('[api/payments/upi] intent creation failed', { name: error instanceof Error ? error.name : 'Error' });
    return NextResponse.json({ error: 'Could not start UPI payment. Please try again.' }, { status: 500 });
  }
}
