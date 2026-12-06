import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { connectDb, db } from '@/lib/db';
import { currentActor, originGuard } from '@/lib/auth';

export async function POST(request: NextRequest) {
  const guarded = await originGuard(); if (guarded) return guarded;
  await connectDb();
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const key = createHash('sha256').update(`refresh:${ip}`).digest('hex');
  const now = new Date();
  await db.authRateLimit.deleteMany({ expiresAt: { $lt: now } });
  const bucket = await db.authRateLimit.findOneAndUpdate({ _id: key }, { $setOnInsert: { attempts: 0, expiresAt: new Date(now.getTime() + 60_000) } }, { upsert: true, returnDocument: 'after' }).lean();
  if (bucket && bucket.attempts >= 30) return NextResponse.json({ error: 'Please wait a moment before refreshing your sign-in.' }, { status: 429 });
  await db.authRateLimit.updateOne({ _id: key }, { $inc: { attempts: 1 } });
  const actor = await currentActor();
  if (!actor) return NextResponse.json({ error: 'Your session has ended. Please sign in again to continue.' }, { status: 401 });
  return NextResponse.json({ ok: true });
}
