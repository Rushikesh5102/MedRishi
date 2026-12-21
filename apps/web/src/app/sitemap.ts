import type { MetadataRoute } from 'next';
import { SEO_CONFIG } from '@/config/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return SEO_CONFIG.publicIndexableRoutes.map((route) => ({
    url: `${SEO_CONFIG.siteUrl}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
