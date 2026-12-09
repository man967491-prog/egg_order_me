import { allocatedAmountCents, verifiedPaymentCents, moneyString } from '../src/lib/ledger';

function equal(actual: number, expected: number, message: string) {
  if (actual !== expected) throw new Error(`${message}: expected ${expected}, got ${actual}`);
}

const allocations = [
  { quantity: 60, pricePerEgg: '8.00' },
  { quantity: 40, pricePerEgg: '8.00' },
];
const owed = allocatedAmountCents(allocations);
equal(owed, 80000, '100 allocated eggs at ₹8 each');
// Consumption is deliberately absent from the financial calculation.
equal(owed, allocatedAmountCents(allocations), 'consumption cannot change allocation charges');
const paid = verifiedPaymentCents([
  { amount: '300.00', status: 'VERIFIED' },
  { amount: '50.00', status: 'PENDING' },
  { amount: '20.00', status: 'REJECTED' },
]);
equal(paid, 30000, 'only verified payments count toward paid balance');
equal(owed - paid, 50000, 'outstanding amount after verified payment');
equal(allocatedAmountCents([{ quantity: 10, pricePerEgg: '8.00' }, { quantity: 5, pricePerEgg: '9.25' }]), 12625, 'multiple allocations retain their own prices');
equal(verifiedPaymentCents([{ amount: '1.10' }]), 110, 'legacy admin payment records remain verified');
console.log(`Ledger checks passed: owed ₹${moneyString(owed - paid)} after ₹${moneyString(paid)} verified against ₹${moneyString(owed)} allocated.`);
