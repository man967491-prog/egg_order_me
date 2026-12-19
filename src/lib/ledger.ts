import type { ClientSession } from 'mongoose';
import { db } from '@/lib/db';

function cents(value: unknown): number {
  if (value instanceof Money) return value.value;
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
export function allocatedAmountCents(allocations: { quantity: number; pricePerEgg: unknown }[]) {
  return allocations.reduce((sum, allocation) => sum + cents(allocation.pricePerEgg) * allocation.quantity, 0);
}
export function verifiedPaymentCents(payments: { amount: unknown; status?: string }[]) {
  // Missing status is the legacy representation of an admin-entered verified receipt.
  return payments.filter((payment) => !payment.status || payment.status === 'VERIFIED').reduce((sum, payment) => sum + cents(payment.amount), 0);
}

export async function balance(userId: string, session?: ClientSession) {
  // MongoDB does not support parallel operations on a single transaction
  // session. Keep these reads ordered because callers also use this helper
  // from inside withTransaction().
  const allocations = await db.eggAllocation.find({ userId }).session(session ?? null).lean();
  const consumptions = await db.eggConsumption.find({ userId }).session(session ?? null).lean();
  const ids = consumptions.map((x) => x._id);
  const adjustments = ids.length ? await db.eggConsumptionAdjustment.find({ consumptionId: { $in: ids } }).session(session ?? null).lean() : [];
  const allocated = allocations.reduce((n, x) => n + x.quantity, 0);
  const consumed = consumptions.reduce((n, x) => n + x.quantity, 0) + adjustments.reduce((n, x) => n + x.quantityDelta, 0);
  return { allocated, consumed, available: allocated - consumed };
}

export async function paymentTotals(userId: string, session?: ClientSession) {
  // These queries can run within a transaction. Serialize session-bound reads
  // to avoid MongoDB transaction-number conflicts (code 117).
  const allocations = await db.eggAllocation.find({ userId }).session(session ?? null).lean();
  const payments = await db.payment.find({ userId }).session(session ?? null).lean();
  const prices = allocations.some((x) => !x.pricePerEgg)
    ? await db.eggPriceHistory.find().sort({ effectiveFrom: 1 }).session(session ?? null).lean()
    : [];
  const pricedAllocations: { quantity: number; pricePerEgg: unknown }[] = [];
  for (const allocation of allocations) {
    let price = allocation.pricePerEgg;
    if (!price) {
      const effective = prices.filter((p) => p.effectiveFrom <= allocation.createdAt).at(-1);
      if (!effective) throw new Error(`Allocation ${allocation._id} has no saved price or historical price record.`);
      price = effective.pricePerEgg;
    }
    pricedAllocations.push({ quantity: allocation.quantity, pricePerEgg: price });
  }
  const owed = allocatedAmountCents(pricedAllocations);
  const pendingNotices = payments.filter((p) => p.status === 'PENDING');
  const paid = verifiedPaymentCents(payments);
  const notified = pendingNotices.reduce((n, x) => n + cents(x.amount), 0);
  return { owed: new Money(fixed(owed)), paid: new Money(fixed(paid)), pending: new Money(fixed(Math.max(0, owed - paid))), pendingNotices: new Money(fixed(notified)) };
}

export async function log(session: ClientSession | undefined, performedById: string, action: string, entityType: string, entityId: string, details: Record<string, unknown>) {
  await db.auditLog.create([{ performedById, action, entityType, entityId, details }], session ? { session } : undefined);
}
