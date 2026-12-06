import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { BRAND_DESCRIPTION, BRAND_NAME, BRAND_TAGLINE } from '@/lib/brand';
import './globals.css';

export const metadata: Metadata = {
  applicationName: BRAND_NAME,
  title: { default: BRAND_NAME, template: `%s | ${BRAND_NAME}` },
  description: `${BRAND_DESCRIPTION} ${BRAND_TAGLINE}`,
  openGraph: { type: 'website', siteName: BRAND_NAME, title: BRAND_NAME, description: BRAND_TAGLINE },
  twitter: { card: 'summary', title: BRAND_NAME, description: BRAND_TAGLINE },
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
