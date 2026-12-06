import type { MetadataRoute } from 'next';
import { BRAND_NAME, BRAND_DESCRIPTION, BRAND_TAGLINE } from '@/lib/brand';
export default function manifest(): MetadataRoute.Manifest {
  return { name: BRAND_NAME, short_name: 'YOY', description: `${BRAND_DESCRIPTION} ${BRAND_TAGLINE}`, start_url: '/dashboard', display: 'standalone', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] };
}
