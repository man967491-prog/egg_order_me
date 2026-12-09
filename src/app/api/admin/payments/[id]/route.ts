import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, withTransaction } from '@/lib/db';
import { requireActor, originGuard } from '@/lib/auth';
import { log, paymentTotals, Money } from '@/lib/ledger';

const decision = z.object({ action: z.enum(['approve','reject']), verificationNotes: z.string().trim().max(500).optional() });

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await originGuard(); if (guard) return guard;
  const { actor, response } = await requireActor('ADMIN'); if (response) return response;
  let data; try { data = decision.parse(await req.json()); } catch { return NextResponse.json({ error: 'Choose approve or reject and provide valid notes.' }, { status: 400 }); }
  const { id } = await params;
  try {
    const result = await withTransaction(async session => {
      const row = await db.payment.findOne({ _id: id, status: 'PENDING' }).session(session).lean();
      if (!row) throw new Error('NOT_PENDING');
      if (data.action === 'approve') {
        const totals = await paymentTotals(row.userId, session), amount = new Money(row.amount);
        if (amount.plus(totals.paid).gt(totals.owed)) throw new Error('OVERPAY');
      }
      const status = data.action === 'approve' ? 'VERIFIED' : 'REJECTED';
      const update = await db.payment.updateOne({ _id: id, status: 'PENDING' }, { $set: { status, verificationNotes: data.verificationNotes || null, verifiedById: actor!.id, verifiedAt: new Date() } }, { session });
      if (update.modifiedCount !== 1) throw new Error('NOT_PENDING');
      await db.user.updateOne({ _id: row.userId }, { $inc: { ledgerVersion: 1 } }, { session });
      await log(session, actor!.id, status === 'VERIFIED' ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED', 'Payment', id, { userId: row.userId, amount: String(row.amount), verificationNotes: data.verificationNotes || '' });
      return { id, status, verifiedById: actor!.id, verifiedAt: new Date(), verificationNotes: data.verificationNotes || null };
    });
    return NextResponse.json(result);
  } catch (e) {
    const reason = e instanceof Error ? e.message : '';
    return NextResponse.json({ error: reason === 'NOT_PENDING' ? 'This payment is no longer pending review.' : reason === 'OVERPAY' ? 'Verifying this amount would exceed the outstanding balance.' : 'Could not update the payment.' }, { status: reason === 'NOT_PENDING' || reason === 'OVERPAY' ? 409 : 400 });
  }
}
