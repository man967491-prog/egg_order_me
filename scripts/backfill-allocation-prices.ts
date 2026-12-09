import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb, db } from '../src/lib/db';

try {
  await connectDb();
  const allocations = await db.eggAllocation.find({ $or: [{ pricePerEgg: { $exists: false } }, { pricePerEgg: null }] }).select('_id createdAt').sort({ createdAt: 1 }).lean();
  if (!allocations.length) {
    console.log('Allocation price backfill is already complete.');
  } else {
    const prices = await db.eggPriceHistory.find().select('pricePerEgg effectiveFrom').sort({ effectiveFrom: 1 }).lean();
    let updated = 0;
    let unresolved = 0;
    for (const allocation of allocations) {
      const price = prices.filter((entry) => entry.effectiveFrom <= allocation.createdAt).at(-1);
      if (!price) { unresolved++; continue; }
      const result = await db.eggAllocation.updateOne(
        { _id: allocation._id, $or: [{ pricePerEgg: { $exists: false } }, { pricePerEgg: null }] },
        { $set: { pricePerEgg: price.pricePerEgg } },
      );
      updated += result.modifiedCount;
    }
    console.log(`Saved historical prices on ${updated} existing allocations.`);
    if (unresolved) throw new Error(`${unresolved} allocations have no price history effective on their allocation date. Add/review historical prices before using their balances.`);
  }
} finally {
  await mongoose.disconnect();
}
