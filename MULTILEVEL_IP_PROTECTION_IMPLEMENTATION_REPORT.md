# MedRishi by Rushimuni Technologies — Multilevel Copyright, Watermark & IP Protection Report

**Date:** 2026-12-21  
**Official Attribution:** **MedRishi by Rushimuni Technologies** *(no `®` symbol used until trademark registration is confirmed)*

---

## 1. Layers Implemented
1. **Centralized Brand Source of Truth ([branding.ts](apps/web/src/config/branding.ts)):** Dynamic copyright year, product/parent brand attribution, document attribution, watermark labels (`default`, `confidential`, `draft`, `pending`, `test`), and explicit legal placeholders.
2. **Portal-Wide Copyright Footers:** Wired into all 3 isolated portals:
   - Pharmacy Admin Portal ([pharmacy-shell.tsx](apps/web/src/components/pharmacy-shell.tsx))
   - Developer Control Center ([platform-shell.tsx](apps/web/src/components/platform-shell.tsx))
   - Public Portal ([public/layout.tsx](apps/web/src/app/public/layout.tsx)) with links to `/privacy-policy`, `/terms-and-conditions`, and `/copyright`.
3. **Printed Invoice Attribution ([invoice-print.tsx](apps/web/src/components/invoice-print.tsx)):** Compact `Powered by MedRishi — by Rushimuni Technologies` footer preserving the pharmacy's legal identity and mandatory GST fields.
4. **Reusable Watermark Component ([document-watermark.tsx](apps/web/src/components/document-watermark.tsx)):** Print-safe, translucent, configurable watermark overlay (`default`, `confidential`, `draft`, `pending`, `test`).
5. **Public IP Notice & Repo Governance:**
   - [`/copyright`](apps/web/src/app/copyright/page.tsx)
   - [COPYRIGHT.md](COPYRIGHT.md)
   - [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## 2. Honestly Documented Post-Launch Enhancements
- Server-side PDF/XLSX metadata embedding & SHA-256 document verification registry (`/api/v1/documents/verify`).
- Platform-level DB-backed branding configuration screen (`/platform/settings/branding`).
- Legal review of trademark/copyright filings before displaying `®` or `™`.
