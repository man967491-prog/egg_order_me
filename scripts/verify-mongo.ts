import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb, db } from '../src/lib/db';

const models = Object.values(db);
try {
  await connectDb();
  const names = new Set((await mongoose.connection.db!.listCollections().toArray()).map((x) => x.name));
  const missing = models.map((m) => m.collection.collectionName).filter((name) => !names.has(name));
  const username = process.env.ADMIN_USERNAME?.trim().toLowerCase() || 'admin';
  const admin = await db.user.findOne({ username, role: 'ADMIN' }).select('_id').lean();
  if (missing.length) throw new Error(`MongoDB collections missing: ${missing.join(', ')}`);
  if (!admin) throw new Error('The initial admin account is missing. Run npm run db:seed.');
  console.log(`MongoDB database verified: ${models.length} Yolk’s On You collections exist.`);
  console.log(`Initial admin verified: username ${username}, role ADMIN.`);
} finally {
  await mongoose.disconnect();
}
