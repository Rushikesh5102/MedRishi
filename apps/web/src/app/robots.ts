import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/public', '/public/conditions', '/public/safety-notices'],
      disallow: ['/app/', '/platform/'],
    },
    sitemap: 'https://medrishi.in/sitemap.xml',
  };
}
