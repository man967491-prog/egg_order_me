import { NextRequest, NextResponse } from 'next/server';
import { connectDb, db } from '@/lib/db';
import { clearSession, currentSessionId, originGuard, requireActor } from '@/lib/auth';

function deviceLabel(value: string) {
  const browser = /Edg\//.test(value) ? 'Edge' : /Firefox\//.test(value) ? 'Firefox' : /Chrome\//.test(value) ? 'Chrome' : /Safari\//.test(value) ? 'Safari' : 'Browser';
  const os = /Windows/i.test(value) ? 'Windows' : /Mac OS/i.test(value) ? 'macOS' : /Android/i.test(value) ? 'Android' : /iPhone|iPad/i.test(value) ? 'iOS' : /Linux/i.test(value) ? 'Linux' : 'device';
  return `${browser} on ${os}`;
}

export async function GET() {
  const { actor, response } = await requireActor(); if (response) return response;
  await connectDb();
  const currentId = await currentSessionId();
  const records = await db.session.find({ userId: actor!.id, expiresAt: { $gt: new Date() } }).sort({ lastUsedAt: -1 }).select('_id rememberMe createdAt lastUsedAt userAgent').lean();
  return NextResponse.json({ sessions: records.map((s) => ({ id: s._id, device: deviceLabel(s.userAgent || ''), createdAt: s.createdAt, lastUsedAt: s.lastUsedAt, rememberMe: s.rememberMe, current: s._id === currentId })) });
}

export async function DELETE(request: NextRequest) {
  const guarded = await originGuard(); if (guarded) return guarded;
  const { actor, response } = await requireActor(); if (response) return response;
  await connectDb();
  const currentId = await currentSessionId();
  const requestedId = new URL(request.url).searchParams.get('id');
  if (!requestedId) {
    await db.session.deleteMany({ userId: actor!.id });
    await clearSession();
    return NextResponse.json({ ok: true, revoked: 'all' });
  }
  const result = await db.session.deleteOne({ _id: requestedId, userId: actor!.id });
  if (!result.deletedCount) return NextResponse.json({ error: 'That sign-in is no longer active.' }, { status: 404 });
  if (requestedId === currentId) await clearSession();
  return NextResponse.json({ ok: true, revoked: requestedId });
}
