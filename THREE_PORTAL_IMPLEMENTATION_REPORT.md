# MedRishi — Three-Portal Ecosystem Implementation Report

**Date:** 2026-12-21  
**Version:** `v1.0.0-rc.1`

---

## 1. Architecture Overview (One Platform, Three Isolated Portals)

| Portal | Routes | Auth Boundary | Data Scope |
| :--- | :--- | :--- | :--- |
| **1. Pharmacy Admin Portal** | `/app/*` (23 pages) | `tenant_users` + `TENANT_JWT_*` secrets + Redis revocation + `FORCE ROW LEVEL SECURITY` | Active organization & authorized branches only |
| **2. Public Portal** | `/`, `/public/*` (5 pages + `robots.txt`, `sitemap.xml`) | **Unauthenticated** | Verified `catalog.*` records & educational notices **only** (zero tenant exposure) |
| **3. Developer Control Portal** | `/platform/*` (7 pages) | `platform_users` + `PLATFORM_JWT_*` secrets + Redis revocation + TOTP MFA | Platform metadata, org lifecycle, global catalog curation, audit logs (zero tenant PII) |

---

## 2. Updates Completed in This Milestone
- **Portal Entry ([page.tsx](apps/web/src/app/page.tsx)):** Updated stale Phase 2 badge to **`v1.0.0-rc.1 — Unified Three-Portal Ecosystem`**.
- **Public Portal Expansion ([layout.tsx](apps/web/src/app/public/layout.tsx)):**
  - Added **`/public/pricing`** ([pricing/page.tsx](apps/web/src/app/public/pricing/page.tsx)) mirroring actual platform plan codes (`STARTER`, `GROWTH`, `CHAIN`, `ENTERPRISE`) without fabricating commercial prices.
  - Added **`/public/legal`** ([legal/page.tsx](apps/web/src/app/public/legal/page.tsx)) with non-prescriptive medical disclaimer, public data isolation disclosure, and Indian regulatory notice.
- **Developer Control Center ([platform-shell.tsx](apps/web/src/components/platform-shell.tsx)):** Replaced stale `"Scheduled Phases"` sidebar block with live **Security Boundary** indicators (`Separate JWT Domain: Active`, `RLS Tenant Isolation: Forced`).

---

## 3. Existing Verified Security Boundaries
- Separate JWT access/refresh secrets, issuers, and audiences for Platform vs Tenant auth (`parseEnvConfig` rejects identical secrets).
- `38/38` tenant tables and `10/10` catalog tables protected by PostgreSQL `ENABLE` + `FORCE ROW LEVEL SECURITY` under non-`BYPASSRLS` role `medrishi_app`.
- Public Portal strictly filters `product: { verificationStatus: 'VERIFIED' }` on search, detail, and comparison endpoints.
- Cross-portal, cross-tenant, branch-scoped RBAC, and immutability checks verified in the **`9/9` file / `29/29` test** live integration suite.

## 4. Honestly Documented Remaining Items (Post-Launch / External)
- **Public Contact / Demo Enquiry persistence endpoint** & spam protection (CAPTCHA / Turnstile) — deferred post-pilot.
- **Commercial payment gateway & subscription billing webhooks** — `STARTER`/`GROWTH`/`CHAIN`/`ENTERPRISE` plan codes and limits exist; live Razorpay/Stripe billing is not yet wired.
- **Dynamic pricing config DB table** — plans are currently defined as clean structured constants in `/public/pricing`.
- **Legal review** of final Privacy Policy / Terms / Cookie Policy text prior to commercial launch.
