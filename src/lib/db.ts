import mongoose, { ClientSession } from 'mongoose';
import { db } from '@/lib/models';

let connection: Promise<typeof mongoose> | undefined;
export async function connectDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Set MONGODB_URI in .env to your MongoDB Atlas eggtrack database.');
  let parsed: URL;
  try { parsed = new URL(uri); } catch { throw new Error('MONGODB_URI is not a valid MongoDB connection URL.'); }
  if (!['mongodb:', 'mongodb+srv:'].includes(parsed.protocol)) throw new Error('MONGODB_URI must use mongodb:// or mongodb+srv://.');
  if (parsed.pathname.length > 1 && decodeURIComponent(parsed.pathname.slice(1)) !== 'eggtrack') throw new Error('MONGODB_URI must point to the eggtrack database.');
  connection ??= mongoose.connect(uri, { dbName: 'eggtrack', serverSelectionTimeoutMS: 10000 });
  try { await connection; } catch (error) { connection = undefined; throw error; }
  return db;
}

export async function withTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  await connectDb();
  const session = await mongoose.startSession();
  let value!: T;
  try { await session.withTransaction(async () => { value = await work(session); }); return value; }
  finally { await session.endSession(); }
}

export { db };
