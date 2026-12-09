import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, withTransaction } from '@/lib/db';
import { requireActor, originGuard } from '@/lib/auth';
import { balance, log, Money } from '@/lib/ledger';

const form = z.object({ quantity: z.number().int().positive().max(10000), consumedAt: z.string().datetime().optional(), notes: z.string().trim().max(500).optional() });
export async function GET() {
  const { actor, response } = await requireActor(); if (response) return response;
  const filter = actor!.role === 'ADMIN' ? {} : { userId: actor!.id };
  const raw = await db.eggConsumption.find(filter).sort({ consumedAt: -1 }).limit(200).populate('userId', 'fullName username').lean();
  const ids = raw.map((x) => x._id);
  const adjustments = ids.length ? await db.eggConsumptionAdjustment.find({ consumptionId: { $in: ids } }).lean() : [];
  const rows = raw.map((r) => {
    const delta = adjustments.filter((a) => a.consumptionId === r._id).reduce((n, a) => n + a.quantityDelta, 0);
    const adjusted = new Money(r.totalAmount).plus(Money.multiply(r.pricePerEgg, delta));
    const { userId, ...row } = r;
    return { ...row, user: userId, adjustedQuantity: r.quantity + delta, adjustedTotalAmount: adjusted.toFixed() };
  });
  return NextResponse.json({ rows });
}
export async function POST(req: NextRequest) {
  const guard = await originGuard(); if (guard) return guard;
  const { actor, response } = await requireActor('USER'); if (response) return response;
  let d; try { d = form.parse(await req.json()); } catch { return NextResponse.json({ error: 'Enter a positive whole number of eggs.' }, { status: 400 }); }
  try {
    const row = await withTransaction(async (session) => {
      await db.user.updateOne({ _id: actor!.id }, { $inc: { ledgerVersion: 1 } }, { session });
      const b = await balance(actor!.id, session); if (d.quantity > b.available) throw new Error('INSUFFICIENT_BALANCE');
      const consumedAt = d.consumedAt ? new Date(d.consumedAt) : new Date(); if (consumedAt.getTime() > Date.now() + 60000) throw new Error('FUTURE_DATE');
      const price = await db.eggPriceHistory.findOne({ effectiveFrom: { $lte: consumedAt } }).sort({ effectiveFrom: -1 }).session(session).lean();
      if (!price) throw new Error('PRICE_NOT_CONFIGURED');
      const totalAmount = Money.multiply(price.pricePerEgg, d.quantity).toFixed();
      const [created] = await db.eggConsumption.create([{ userId: actor!.id, quantity: d.quantity, consumedAt, idempotencyKey: req.headers.get('idempotency-key') || undefined, notes: d.notes || null, pricePerEgg: price.pricePerEgg, totalAmount }], { session });
      await log(session, actor!.id, 'CONSUMPTION_RECORDED', 'EggConsumption', created.id, { quantity: d.quantity, total: totalAmount }); return created;
    });
    return NextResponse.json({ row: { ...row.toObject(), id: row.id, pricePerEgg: String(row.pricePerEgg), totalAmount: String(row.totalAmount) } }, { status: 201 });
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    return NextResponse.json({ error: m === 'INSUFFICIENT_BALANCE' ? 'You do not have enough eggs available.' : m === 'PRICE_NOT_CONFIGURED' ? 'The administrator has not set an egg price yet.' : m === 'FUTURE_DATE' ? 'Consumption date cannot be in the future.' : 'Could not record consumption.' }, { status: m === 'INSUFFICIENT_BALANCE' ? 409 : 400 });
  }
}
