import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb, db } from '../src/lib/db';

const base = (process.env.EGGTRACK_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const username = process.env.ADMIN_USERNAME || 'admin';
const password = process.env.ADMIN_PASSWORD;
if (!password || password.length < 12) throw new Error('Set ADMIN_PASSWORD in your local .env before running auth:verify.');
const origin = new URL(base).origin;
const headers = (cookie: string) => ({ cookie, origin });
async function signIn(rememberMe: boolean) {
  const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ username, password, rememberMe }) });
  if (!response.ok) throw new Error(`Admin login failed with HTTP ${response.status}.`);
  const setCookie = response.headers.getSetCookie().find(value => value.startsWith('eggtrack_session='));
  if (!setCookie) throw new Error('Login did not return the session cookie.');
  if (!/;\s*httponly/i.test(setCookie) || !/;\s*samesite=strict/i.test(setCookie)) throw new Error('Session cookie is missing HttpOnly or SameSite=Strict.');
  if (process.env.NODE_ENV === 'production' && !/;\s*secure/i.test(setCookie)) throw new Error('Production session cookie is missing Secure.');
  return { header: setCookie.split(';', 1)[0], setCookie, id: setCookie.split('=', 2)[1].split('.', 1)[0] };
}

try {
  const persistent = await signIn(true);
  const maxAge = Number(/;\s*max-age=(\d+)/i.exec(persistent.setCookie)?.[1]);
  if (maxAge !== Number(process.env.SESSION_DURATION_DAYS || 30) * 86400) throw new Error('Remembered session did not receive the configured persistent cookie lifetime.');
  const identity = await fetch(`${base}/api/auth/me`, { headers: { cookie: persistent.header } }).then(r => r.json()) as { user?: { username?: string; role?: string } | null };
  if (identity.user?.username !== username || identity.user.role !== 'ADMIN') throw new Error('Session did not resolve to the configured administrator.');

  const refreshed = await fetch(`${base}/api/auth/refresh`, { method: 'POST', headers: headers(persistent.header) });
  if (!refreshed.ok) throw new Error(`Session refresh returned HTTP ${refreshed.status}.`);
  const sessions = await fetch(`${base}/api/auth/sessions`, { headers: { cookie: persistent.header } }).then(r => r.json()) as { sessions?: Array<{ id: string; current?: boolean; rememberMe?: boolean }> };
  if (!sessions.sessions?.some(s => s.id === persistent.id && s.current && s.rememberMe)) throw new Error('Active session details were not listed correctly.');

  const dashboard = await fetch(`${base}/api/dashboard`, { headers: { cookie: persistent.header } });
  if (!dashboard.ok) throw new Error(`Authenticated dashboard API returned HTTP ${dashboard.status}.`);
  for (const path of ['/api/admin/users', '/api/admin/allocations', '/api/admin/payments', '/api/admin/prices', '/api/admin/audit', '/api/requests', '/api/consumptions']) {
    const response = await fetch(`${base}${path}`, { headers: { cookie: persistent.header } });
    if (!response.ok) throw new Error(`Authenticated ${path} returned HTTP ${response.status}.`);
  }
  const page = await fetch(`${base}/dashboard`, { headers: { cookie: persistent.header } });
  if (!page.ok) throw new Error(`Authenticated dashboard page returned HTTP ${page.status}.`);

  await connectDb();
  await db.session.updateOne({ _id: persistent.id }, { $set: { absoluteExpiresAt: new Date(Date.now() - 1000) } });
  const expired = await fetch(`${base}/api/dashboard`, { headers: { cookie: persistent.header } });
  if (expired.status !== 401) throw new Error('An expired absolute session was not rejected.');
  const loggedOut = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: headers(persistent.header) });
  if (!loggedOut.ok) throw new Error(`Logout returned HTTP ${loggedOut.status}.`);
  const afterLogout = await fetch(`${base}/api/auth/me`, { headers: { cookie: persistent.header } }).then(r => r.json()) as { user?: unknown };
  if (afterLogout.user) throw new Error('Logout left the session authenticated.');

  const temporary = await signIn(false);
  if (/;\s*max-age=|;\s*expires=/i.test(temporary.setCookie)) throw new Error('A non-persistent sign-in did not use a browser-session cookie.');
  const revoked = await fetch(`${base}/api/auth/sessions?id=${encodeURIComponent(temporary.id)}`, { method: 'DELETE', headers: headers(temporary.header) });
  if (!revoked.ok) throw new Error(`Revoke current session returned HTTP ${revoked.status}.`);
  const afterRevoke = await fetch(`${base}/api/dashboard`, { headers: { cookie: temporary.header } });
  if (afterRevoke.status !== 401) throw new Error('Revoking the current session did not block dashboard access.');

  console.log(`Session verification passed for ${username}: remembered and browser-session cookies, HttpOnly/SameSite, refresh, active-session listing, absolute expiry, current-session revoke, dashboard, and logout.`);
} finally {
  await mongoose.disconnect();
}
