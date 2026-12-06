import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { connectDb, db } from '@/lib/db';
import { createSession, originGuard } from '@/lib/auth';
const schema = z.object({ username: z.string().trim().min(1).max(64), password: z.string().min(1).max(200), rememberMe: z.boolean().default(true) });
export async function POST(req: NextRequest) {
  const guarded = await originGuard(); if (guarded) return guarded;
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  let body; try { body = schema.parse(await req.json()); } catch { return NextResponse.json({ error: 'Enter a valid username and password.' }, { status: 400 }); }
  await connectDb();
  const username = body.username.toLowerCase();
  const key = createHash('sha256').update(`${ip}:${username}`).digest('hex'); const now = new Date();
  await db.authRateLimit.deleteMany({ expiresAt: { $lt: now } });
  const bucket = await db.authRateLimit.findOneAndUpdate({ _id: key }, { $setOnInsert: { attempts: 0, expiresAt: new Date(Date.now() + 15 * 60_000) } }, { upsert: true, returnDocument: 'after' }).lean();
  if (bucket && bucket.attempts >= 10 && bucket.expiresAt > now) return NextResponse.json({ error: 'Too many login attempts. Try again later.' }, { status: 429 });
  const user = await db.user.findOne({ username }).lean();
  const ok = !!user && user.status === 'ACTIVE' && await bcrypt.compare(body.password, user.passwordHash);
  if (!ok) { await db.authRateLimit.updateOne({ _id: key }, { $inc: { attempts: 1 } }); return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 }); }
  await db.authRateLimit.deleteOne({ _id: key }); await createSession(user._id, body.rememberMe, req);
  return NextResponse.json({ user: { id: user._id, fullName: user.fullName, role: user.role } });
}
