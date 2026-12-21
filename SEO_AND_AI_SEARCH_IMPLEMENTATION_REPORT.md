# MedRishi by Rushimuni Technologies — SEO & AI Search (GEO/AEO) Report

**Date:** 2026-12-21

## 1. Live Technical SEO & AI Discovery Implemented
- **Centralized Config ([seo.ts](apps/web/src/config/seo.ts)):** Uses `NEXT_PUBLIC_SITE_URL` env override (zero hardcoded invented production domains) + `BRANDING` single source of truth.
- **Root Metadata & JSON-LD ([layout.tsx](apps/web/src/app/layout.tsx)):** Added `metadataBase`, `title.template`, Open Graph (`en_IN`), Twitter metadata, and valid **`Organization` + `SoftwareApplication` JSON-LD** graph (no fabricated ratings, reviews, or offers).
- **Dynamic `robots.txt` ([robots.ts](apps/web/src/app/robots.ts)):** Allows all public routes + `/llms.txt`; explicitly disallows `/app/`, `/platform/`, and `/api/`.
- **Dynamic `sitemap.xml` ([sitemap.ts](apps/web/src/app/sitemap.ts)):** Lists all 9 public indexable routes (`/`, `/public`, `/public/conditions`, `/public/safety-notices`, `/public/pricing`, `/public/legal`, `/privacy-policy`, `/terms-and-conditions`, `/copyright`) with `lastModified`, excluding all private/auth routes.
- **AI Search Discovery ([llms.txt](apps/web/src/app/llms.txt/route.ts)):** Static supplementary discovery route documenting public endpoints and strict privacy boundaries.

## 2. External Setup Required After Domain Launch
- Set `NEXT_PUBLIC_SITE_URL=https://<official-domain>` in production environment.
- Verify domain in **Google Search Console** & **Bing Webmaster Tools**, submit `/sitemap.xml`.
- Configure **GA4** Measurement ID (strictly excluding PHI, prescriptions, and customer PII).
- Set up **Google Business Profile** only for a real, verified office location.
