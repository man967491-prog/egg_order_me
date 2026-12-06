import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { connectDb, db } from '@/lib/db';

const COOKIE = 'eggtrack_session';
const positiveInt = (value: string | undefined, fallback: number, max: number) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= max ? parsed : fallback;
};
export const SESSION_DURATION_DAYS = positiveInt(process.env.SESSION_DURATION_DAYS, 30, 90);
const SESSION_IDLE_HOURS = positiveInt(process.env.SESSION_IDLE_HOURS, 24, 24 * 30);
const DAY = 86_400_000;
if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) throw new Error('SESSION_SECRET must be configured in production.');
const hash = (value: string) => createHmac('sha256', process.env.SESSION_SECRET || 'eggtrack-local-development-only').update(value).digest();
const equalHash = (expected: Buffer, candidate: Buffer) => expected.length === candidate.length && timingSafeEqual(expected, candidate);
const tokenFromCookie = (value?: string) => {
  if (!value) return null;
  const [id, secret, ...extra] = value.split('.');
  if (!id || !secret || extra.length) return null;
  return { id, secret };
};
export type Actor = { id: string; username: string; fullName: string; role: 'ADMIN' | 'USER' };

export async function currentSessionId() {
  const token = tokenFromCookie((await cookies()).get(COOKIE)?.value);
  return token?.id ?? null;
}

export async function currentActor(): Promise<Actor | null> {
  await connectDb();
  const token = tokenFromCookie((await cookies()).get(COOKIE)?.value);
  if (!token) return null;
  const session = await db.session.findById(token.id).lean();
  if (!session || !equalHash(Buffer.from(session.tokenHash, 'hex'), hash(token.secret))) return null;
  const now = new Date();
  const absoluteExpiry = session.absoluteExpiresAt ?? session.createdAt;
  if (session.expiresAt <= now || absoluteExpiry <= now) {
    await db.session.deleteOne({ _id: session._id });
    return null;
  }
  const user = await db.user.findById(session.userId).lean();
  if (!user || user.status !== 'ACTIVE') {
    await db.session.deleteOne({ _id: session._id });
    return null;
  }
  const idleExpiry = new Date(Math.min(now.getTime() + SESSION_IDLE_HOURS * 3_600_000, absoluteExpiry.getTime()));
  await db.session.updateOne({ _id: session._id }, { $set: { lastUsedAt: now, expiresAt: idleExpiry } });
  return { id: user._id, username: user.username, fullName: user.fullName, role: user.role };
}

export async function requireActor(role?: 'ADMIN' | 'USER') {
  const actor = await currentActor();
  if (!actor) return { actor: null, response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }) };
  if (role && actor.role !== role) return { actor: null, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  return { actor, response: null };
}

export async function originGuard() {
  const h = await headers();
  const origin = h.get('origin');
  if (!origin) return NextResponse.json({ error: 'Request origin is required.' }, { status: 403 });
  try {
    const expected = new URL(h.get('x-forwarded-host') ? `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host')}` : `https://${h.get('host')}`).host;
    if (new URL(origin).host !== expected) return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  } catch { return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 }); }
  return null;
}

export async function createSession(userId: string, rememberMe: boolean, request: NextRequest) {
  await connectDb();
  const now = new Date();
  const durationMs = rememberMe ? SESSION_DURATION_DAYS * DAY : SESSION_IDLE_HOURS * 3_600_000;
  const absoluteExpiresAt = new Date(now.getTime() + durationMs);
  const expiresAt = new Date(Math.min(now.getTime() + SESSION_IDLE_HOURS * 3_600_000, absoluteExpiresAt.getTime()));
  const id = randomUUID();
  const secret = randomBytes(32).toString('base64url');
  await db.session.create({ _id: id, userId, tokenHash: hash(secret).toString('hex'), rememberMe, absoluteExpiresAt, expiresAt, lastUsedAt: now, userAgent: request.headers.get('user-agent')?.slice(0, 500) || '', ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim().slice(0, 80) || '' });
  const jar = await cookies();
  const options = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/', ...(rememberMe ? { expires: absoluteExpiresAt, maxAge: SESSION_DURATION_DAYS * 86400 } : {}) };
  jar.set(COOKIE, `${id}.${secret}`, options);
}

export async function clearSession() {
  await connectDb();
  const jar = await cookies();
  const token = tokenFromCookie(jar.get(COOKIE)?.value);
  if (token) await db.session.deleteOne({ _id: token.id, tokenHash: hash(token.secret).toString('hex') });
  jar.delete(COOKIE);
}

export function durationMsForSession(rememberMe: boolean) {
  return rememberMe ? SESSION_DURATION_DAYS * DAY : SESSION_IDLE_HOURS * 3_600_000;
}
