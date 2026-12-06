import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDb, db } from '../src/lib/db';

try {
  await connectDb();
  const username = process.env.ADMIN_USERNAME?.trim().toLowerCase() || 'admin';
  const password = process.env.ADMIN_PASSWORD;
  const fullName = process.env.ADMIN_FULL_NAME?.trim() || 'Yolk’s On You Administrator';
  if (!password || password.length < 12) throw new Error('Set ADMIN_PASSWORD (minimum 12 characters) in your local .env before seeding.');
  const existing = await db.user.findOne({ username }).lean();
  if (existing) {
    if (existing.role !== 'ADMIN') throw new Error('The configured administrator username belongs to a non-admin account.');
    console.log(`Admin ${username} already exists; leaving it unchanged.`);
  } else {
    await db.user.create({ username, fullName, passwordHash: await bcrypt.hash(password, 12), role: 'ADMIN' });
    console.log(`Created administrator ${username}.`);
  }
} finally {
  await mongoose.disconnect();
}
