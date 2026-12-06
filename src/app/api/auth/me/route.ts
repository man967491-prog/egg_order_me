import { NextResponse } from 'next/server';
import { currentActor } from '@/lib/auth';
export async function GET(){return NextResponse.json({user:await currentActor()});}
