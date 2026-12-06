import { NextResponse } from 'next/server';
import { clearSession, originGuard } from '@/lib/auth';
export async function POST(){const g=await originGuard();if(g)return g;await clearSession();return NextResponse.json({ok:true});}
