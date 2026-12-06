import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb } from '../src/lib/db';
import { db } from '../src/lib/models';

try {
  await connectDb();
  for (const model of Object.values(db)) await model.createIndexes();
  console.log('MongoDB Atlas connection verified and Yolk’s On You indexes created.');
} finally {
  await mongoose.disconnect();
}
