import type { ClientSession } from 'mongoose';
import { db } from '@/lib/db';

function cents(value: unknown): number {
  const s = String(value ?? '0');
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) throw new Error('Money value must have no more than two decimal places.');
  return Number(m[2]) * 100 * (m[1] ? -1 : 1) + Number((m[3] ?? '').padEnd(2, '0')) * (m[1] ? -1 : 1);
}
const fixed = (n: number) => `${n < 0 ? '-' : ''}${Math.floor(Math.abs(n) / 100)}.${String(Math.abs(n) % 100).padStart(2, '0')}`;
export class Money {
  readonly value: number;
  constructor(value: unknown = 0) { this.value = cents(value); }
  plus(value: unknown) { return new Money(fixed(this.value + cents(value))); }
  minus(value: unknown) { return new Money(fixed(this.value - cents(value))); }
  lt(value: unknown) { return this.value < cents(value); }
  lte(value: unknown) { return this.value <= cents(value); }
  gt(value: unknown) { return this.value > cents(value); }
  toFixed() { return fixed(this.value); }
  toJSON() { return this.toFixed(); }
  static multiply(value: unknown, quantity: number) { return new Money(fixed(cents(value) * quantity)); }
}
export const moneyCents = cents;
export const moneyString = fixed;

export async function balance(userId: string, session?: ClientSession) {
  const [allocations, consumptions] = await Promise.all([
    db.eggAllocation.find({ userId }).session(session ?? null).lean(),
    db.eggConsumption.find({ userId }).session(session ?? null).lean(),
  ]);
  const ids = consumptions.map((x) => x._id);
  const adjustments = ids.length ? await db.eggConsumptionAdjustment.find({ consumptionId: { $in: ids } }).session(session ?? null).lean() : [];
  const allocated = allocations.reduce((n, x) => n + x.quantity, 0);
  const consumed = consumptions.reduce((n, x) => n + x.quantity, 0) + adjustments.reduce((n, x) => n + x.quantityDelta, 0);
  return { allocated, consumed, available: allocated - consumed };
}

export async function paymentTotals(userId: string, session?: ClientSession) {
  const [consumptions, payments] = await Promise.all([
    db.eggConsumption.find({ userId }).session(session ?? null).lean(),
    db.payment.find({ userId }).session(session ?? null).lean(),
  ]);
  const ids = consumptions.map((x) => x._id);
  const adjustments = ids.length ? await db.eggConsumptionAdjustment.find({ consumptionId: { $in: ids } }).session(session ?? null).lean() : [];
  const consumptionById = new Map(consumptions.map((x) => [x._id, x]));
  let owed = consumptions.reduce((n, x) => n + cents(x.totalAmount), 0);
  for (const a of adjustments) { const c = consumptionById.get(a.consumptionId); if (c) owed += cents(c.pricePerEgg) * a.quantityDelta; }
  const paid = payments.reduce((n, x) => n + cents(x.amount), 0);
  return { owed: new Money(fixed(owed)), paid: new Money(fixed(paid)), pending: new Money(fixed(owed - paid)) };
}

export async function log(session: ClientSession | undefined, performedById: string, action: string, entityType: string, entityId: string, details: Record<string, unknown>) {
  await db.auditLog.create([{ performedById, action, entityType, entityId, details }], session ? { session } : undefined);
}
