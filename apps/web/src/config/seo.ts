import { BRANDING } from './branding';

/**
 * Centralized SEO & AI Search (GEO/AEO) Configuration.
 * Override NEXT_PUBLIC_SITE_URL in production with your verified official domain.
 */
export const SEO_CONFIG = {
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  siteName: BRANDING.fullAttribution,
  defaultTitle: 'MedRishi — Pharmacy Management & Medicine Intelligence Platform',
  titleTemplate: `%s | ${BRANDING.fullAttribution}`,
  defaultDescription:
    'Multi-tenant Indian pharmacy management, offline-capable POS billing, FEFO inventory, GST accounting, OCR invoice drafts, and verified medicine intelligence by Rushimuni Technologies.',
  locale: 'en_IN',
  language: 'en',
  keywords: [
    'pharmacy management software India',
    'pharmacy billing software',
    'medical store POS software',
    'FEFO pharmacy inventory',
    'GST pharmacy accounting',
    'medicine composition search',
    'multi-branch pharmacy ERP',
    'MedRishi',
    'Rushimuni Technologies',
  ],
  publicIndexableRoutes: [
    { path: '/', changeFrequency: 'weekly' as const, priority: 1.0 },
    { path: '/public', changeFrequency: 'daily' as const, priority: 0.95 },
    { path: '/public/about', changeFrequency: 'monthly' as const, priority: 0.85 },
    { path: '/public/conditions', changeFrequency: 'weekly' as const, priority: 0.8 },
    { path: '/public/safety-notices', changeFrequency: 'daily' as const, priority: 0.85 },
    { path: '/public/pricing', changeFrequency: 'monthly' as const, priority: 0.8 },
    { path: '/public/legal', changeFrequency: 'monthly' as const, priority: 0.4 },
    { path: '/privacy-policy', changeFrequency: 'monthly' as const, priority: 0.4 },
    { path: '/terms-and-conditions', changeFrequency: 'monthly' as const, priority: 0.4 },
    { path: '/copyright', changeFrequency: 'monthly' as const, priority: 0.4 },
  ],
} as const;
