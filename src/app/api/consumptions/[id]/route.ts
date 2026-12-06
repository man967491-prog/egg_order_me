import { NextRequest, NextResponse } from 'next/server';
import { db, withTransaction } from '@/lib/db';
import { requireActor, originGuard } from '@/lib/auth';
import { log, paymentTotals } from '@/lib/ledger';

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guarded = await originGuard(); if (guarded) return guarded;
  const { actor, response } = await requireActor('USER'); if (response) return response;
  const { id } = await params;
  try {
    await withTransaction(async session => {
      await db.user.updateOne({ _id: actor!.id }, { $inc: { ledgerVersion: 1 } }, { session });
      const record = await db.eggConsumption.findOne({ _id: id, userId: actor!.id }).session(session).lean();
      if (!record) throw new Error('NOT_FOUND');
      if (Date.now() - record.createdAt.getTime() > 10_000) throw new Error('UNDO_EXPIRED');
      const existing = await db.eggConsumptionAdjustment.exists({ consumptionId: id }).session(session);
      if (existing) throw new Error('ALREADY_ADJUSTED');
      const totals = await paymentTotals(actor!.id, session);
      if (totals.owed.minus(record.totalAmount).lt(totals.paid)) throw new Error('CREDIT_REQUIRED');
      const [adjustment] = await db.eggConsumptionAdjustment.create([{ consumptionId: id, quantityDelta: -record.quantity, notes: 'Student undo within 10 seconds', adjustedById: actor!.id }], { session });
      await log(session, actor!.id, 'CONSUMPTION_UNDONE', 'EggConsumption', id, { adjustmentId: adjustment.id, quantityDelta: -record.quantity });
    });
    return NextResponse.json({ ok: true });
  } catch (cause) {
    const code = cause instanceof Error ? cause.message : '';
    const status = code === 'NOT_FOUND' ? 404 : code === 'UNDO_EXPIRED' || code === 'ALREADY_ADJUSTED' || code === 'CREDIT_REQUIRED' ? 409 : 400;
    const error = code === 'NOT_FOUND' ? 'That entry could not be found.' : code === 'UNDO_EXPIRED' ? 'The undo window has passed.' : code === 'ALREADY_ADJUSTED' ? 'That entry has already been changed.' : code === 'CREDIT_REQUIRED' ? 'This change would turn paid money into a credit. Contact the administrator.' : 'Could not undo that entry.';
    return NextResponse.json({ error }, { status });
  }
}
