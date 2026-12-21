import { NextResponse } from 'next/server';
import { BRANDING } from '@/config/branding';
import { SEO_CONFIG } from '@/config/seo';

export const dynamic = 'force-static';

export function GET() {
  const body = `# ${BRANDING.fullAttribution}

> ${SEO_CONFIG.defaultDescription}

## Public Routes
- ${SEO_CONFIG.siteUrl}/ — Portal overview
- ${SEO_CONFIG.siteUrl}/public — Public Medicine Search (verified catalog only, educational reference)
- ${SEO_CONFIG.siteUrl}/public/conditions — Educational disease & medical references (non-prescriptive)
- ${SEO_CONFIG.siteUrl}/public/safety-notices — CDSCO/NPPA safety notices & FAQs
- ${SEO_CONFIG.siteUrl}/public/pricing — SaaS plan tiers (STARTER, GROWTH, CHAIN, ENTERPRISE)
- ${SEO_CONFIG.siteUrl}/privacy-policy — Draft Privacy Policy
- ${SEO_CONFIG.siteUrl}/terms-and-conditions — Draft Terms & Conditions
- ${SEO_CONFIG.siteUrl}/copyright — Copyright & IP Notice

## Strict Data Boundaries
- Private pharmacy inventory, prescriptions, customer records, and financial data (/app/*) and platform administration (/platform/*) are strictly authenticated, isolated via PostgreSQL Row-Level Security, and disallowed from crawling.
`;

  return new NextResponse(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
