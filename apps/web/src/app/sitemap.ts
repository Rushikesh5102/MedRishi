import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://medrishi.in';
  return [
    { url: `${baseUrl}/public`, changeFrequency: 'daily', priority: 1 },
    { url: `${baseUrl}/public/conditions`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/public/safety-notices`, changeFrequency: 'daily', priority: 0.8 },
  ];
}
