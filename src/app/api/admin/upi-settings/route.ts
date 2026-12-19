import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, withTransaction } from '@/lib/db';
import { requireActor, originGuard } from '@/lib/auth';
import { log } from '@/lib/ledger';

const schema = z.object({
  vpa: z.string().trim().regex(/^[A-Za-z0-9._-]{1,128}@[A-Za-z0-9.-]{2,64}$/, 'Enter a valid UPI ID.'),
  merchantName: z.string().trim().min(2).max(100),
});

export async function GET() {
  const { response } = await requireActor('ADMIN');
  if (response) return response;
  const settings = await db.upiSettings.findById('upi').select('vpa merchantName updatedAt').lean();
  return NextResponse.json({ settings: settings ?? null });
}

export async function POST(req: NextRequest) {
  const guard = await originGuard(); if (guard) return guard;
  const { actor, response } = await requireActor('ADMIN');
  if (response) return response;
  let data;
  try { data = schema.parse(await req.json()); }
  catch { return NextResponse.json({ error: 'Enter a valid UPI ID and merchant name.' }, { status: 400 }); }

  const settings = await withTransaction(async session => {
    const row = await db.upiSettings.findOneAndUpdate(
      { _id: 'upi' },
      { $set: { vpa: data.vpa, merchantName: data.merchantName, updatedById: actor!.id } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true, session },
    );
    await log(session, actor!.id, 'UPI_SETTINGS_UPDATED', 'UpiSettings', 'upi', { vpa: data.vpa, merchantName: data.merchantName });
    return { vpa: row.vpa, merchantName: row.merchantName, updatedAt: row.updatedAt };
  });
  return NextResponse.json({ settings });
}
