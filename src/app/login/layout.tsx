import type { Metadata } from 'next';
import { BRAND_NAME, BRAND_TAGLINE } from '@/lib/brand';
export const metadata: Metadata = { title: 'Sign in', description: `${BRAND_NAME}. ${BRAND_TAGLINE}` };
export default function LoginLayout({ children }: { children: React.ReactNode }) { return children; }
