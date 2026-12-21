import type { MetadataRoute } from 'next';
import { SEO_CONFIG } from '@/config/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/public',
          '/public/conditions',
          '/public/safety-notices',
          '/public/pricing',
          '/public/legal',
          '/privacy-policy',
          '/terms-and-conditions',
          '/copyright',
          '/llms.txt',
        ],
        disallow: ['/app/', '/platform/', '/api/'],
      },
    ],
    sitemap: `${SEO_CONFIG.siteUrl}/sitemap.xml`,
  };
}
