import {redirect} from 'next/navigation';import {currentActor} from '@/lib/auth';import Portal from '@/components/portal';
import type { Metadata } from 'next';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'My Dashboard', description: 'Your eggs, usage, requests, and payments in one place.' };
export default async function Dashboard(){const actor=await currentActor();if(!actor)redirect('/login?session=expired&next=%2Fdashboard');return <Portal initialUser={actor}/>}
