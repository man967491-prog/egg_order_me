import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, withTransaction } from '@/lib/db';
import { requireActor, originGuard } from '@/lib/auth';
import { log } from '@/lib/ledger';

const form = z.object({ userId: z.string().min(1), quantity: z.number().int().positive().max(100000), notes: z.string().trim().max(500).optional(), adjustment: z.boolean().optional() });

export async function GET() {
  const { response } = await requireActor('ADMIN'); if (response) return response;
  const rows = await db.eggAllocation.find().sort({ createdAt: -1 }).limit(500).populate('userId', 'fullName username').populate('allocatedById', 'fullName').lean();
  return NextResponse.json({ rows: rows.map(({ userId, allocatedById, ...r }) => ({ ...r, user: userId, allocatedBy: allocatedById, pricePerEgg: r.pricePerEgg ? String(r.pricePerEgg) : null })) });
}

export async function POST(req: NextRequest) {
  const g = await originGuard(); if (g) return g;
  const { actor, response } = await requireActor('ADMIN'); if (response) return response;
  let d; try { d = form.parse(await req.json()); } catch { return NextResponse.json({ error: 'Invalid allocation.' }, { status: 400 }); }
  try {
    const row = await withTransaction(async session => {
      const user = await db.user.findById(d.userId).session(session).lean();
      if (!user || user.role !== 'USER' || user.status !== 'ACTIVE') throw new Error('BAD_USER');
      const price = await db.eggPriceHistory.findOne({ effectiveFrom: { $lte: new Date() } }).sort({ effectiveFrom: -1 }).session(session).lean();
      if (!price) throw new Error('NO_PRICE');
      const [a] = await db.eggAllocation.create([{ userId: d.userId, quantity: d.quantity, pricePerEgg: price.pricePerEgg, idempotencyKey: req.headers.get('idempotency-key') || undefined, notes: d.notes || null, type: d.adjustment ? 'ADJUSTMENT' : 'STANDARD', allocatedById: actor!.id }], { session });
      await log(session, actor!.id, d.adjustment ? 'ALLOCATION_ADJUSTED' : 'EGGS_ALLOCATED', 'EggAllocation', a.id, { quantity: d.quantity, userId: d.userId, pricePerEgg: String(price.pricePerEgg), notes: d.notes || '' });
      return a;
    });
    return NextResponse.json({ row: { ...row.toObject(), pricePerEgg: String(row.pricePerEgg) } }, { status: 201 });
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    return NextResponse.json({ error: m === 'BAD_USER' ? 'Select an active member account.' : m === 'NO_PRICE' ? 'Set an egg price before recording an allocation.' : 'Could not record allocation.' }, { status: 400 });
  }
}
