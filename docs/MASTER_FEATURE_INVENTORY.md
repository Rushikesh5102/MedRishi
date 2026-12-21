# MEDRISHI — Master Feature Inventory (Repository-Verified)

**Product:** MedRishi by Rushimuni Technologies  
**Last Verified Against Code:** 2026-12-21  
**Codebase Scale:** 57 Prisma models · 120+ NestJS API endpoints · 43 Next.js App Router routes · 14 API modules  

Status legend:
- **✅ Implemented** — Real backend API + database model + UI exist in the repository.
- **🟡 Boundary / Config Needed** — Code boundary exists; requires external API keys, legal registration, or real-world deployment config.
- **🔵 Post-Launch / Expansion** — Planned enhancement beyond First Release.

---

## 1. Release Classification Summary

| Track | Scope |
|---|---|
| **First Release (Pilot-Ready Core)** | Three portals, RLS multi-tenancy, RBAC + custom overrides, subscription plan/limit manager, POS & offline sync, inventory/FEFO/stock count, PO → GRN → returns, prescriptions/Schedule registers, double-entry accounting & GST, live public medicine APIs (OpenFDA/RxNorm/DailyMed/PubChem) + bulk CSV import, OCR draft pipeline, encrypted backups & WAL/PITR. |
| **Post-Launch Roadmap** | Automated Razorpay AutoPay webhooks (after Rushimuni Technologies registration), Google OAuth sign-in for Public Portal, Gmail OAuth verification, WhatsApp Business API credentials, subdomain routing (`app.` / `admin.`), UI completion for Purchase Return debit-note tab & Sales Return quarantine selector, real legacy ERP vendor fixture testing. |
| **Enterprise Expansion** | Dedicated KMS/cloud offsite DR, Meilisearch cluster, native desktop Tauri SQLite packaging, white-labeling, advanced ML demand forecasting, commercial DrugSetu/MIMS/CIMS licensing. |

---

## 2. Module-by-Module Verified Status

| Module | Status | Key Code Evidence |
|---|---|---|
| **Multi-tenant Architecture & RLS** | ✅ Implemented | `packages/db/prisma/schema.prisma`, `rls_and_security.sql` (`FORCE ROW LEVEL SECURITY`) |
| **Unified Login Gate & Welcome Animation** | ✅ Implemented | `apps/web/src/components/unified-login.tsx`, `welcome-overlay.tsx` |
| **Platform vs. Tenant Auth Separation** | ✅ Implemented | `PlatformJwtGuard` / `platform_sessions` vs `TenantContextGuard` / `tenant_sessions` |
| **8 Roles + Granular RBAC + Custom Overrides** | ✅ Implemented | `Role`, `RolePermission`, `UserPermissionOverride` (`GRANT`/`DENY`), `apps/web/src/app/app/roles` |
| **Operational Dashboard** | ✅ Implemented | `GET /tenant/dashboard`, `apps/web/src/app/app/dashboard/page.tsx` |
| **Global Medicine Catalogue & Provenance** | ✅ Implemented | `ActiveIngredient`, `SaltForm`, `GenericFormulation`, `MedicineProduct`, `MedicinePack`, `SourceProvenance`, `IngestionCandidate` |
| **Free Public Medicine Data APIs (No Key)** | ✅ Implemented | `OpenDrugDataService`: **OpenFDA NDC (CC0)**, **NIH RxNorm**, **NIH DailyMed SPL**, **NCBI PubChem** → `POST /platform/catalog/fetch-public` |
| **Bulk CSV/JSON Open Dataset Importer** | ✅ Implemented | `POST /platform/catalog/bulk-import` (`JAN_AUSHADHI`, `NLEM`, `CDSCO`, `NPPA`, `OPENSOURCE_DATASET`) |
| **Commercial Drug APIs (DrugSetu / MIMS / CIMS)** | 🟡 Boundary / Config Needed | Provider status hooks ready; requires commercial B2B keys |
| **Medicine Intelligence (4-Category Match)** | ✅ Implemented | `medicine-intelligence.controller.ts`, `apps/web/src/app/app/intelligence/page.tsx` |
| **Inventory, Batches, FEFO & Transfers** | ✅ Implemented | `InventoryBatch`, `StockMovement`, `StockTransfer`, `/app/inventory` |
| **Physical Stock Counting & CSV Export** | ✅ Implemented | `tab === 'count'` + CSV export in `apps/web/src/app/app/inventory/page.tsx` |
| **Suppliers, Multi-line POs & GRNs** | ✅ Implemented | `Supplier`, `PurchaseOrder`, `GoodsReceiptNote`, `/app/purchases`, `/app/suppliers` |
| **Purchase Returns (API)** | ✅ Implemented (UI expansion 🔵) | `POST /purchases/returns` live; dedicated debit-note tab queued for UI polish |
| **POS Billing, Shortcuts & Offline Sync** | ✅ Implemented | `SalesInvoice`, `SalesPayment`, `POST /sync`, `/app/pos` (IndexedDB offline queue) |
| **Sales Returns (API)** | ✅ Implemented (Disposition UI 🔵) | `POST /returns` live; full quarantine disposition workflow queued for UI polish |
| **Customers & Consent Management** | ✅ Implemented | `Customer`, `PATCH /customers/:id/consent`, `/app/customers` |
| **Prescriptions & H1/X/NDPS Registers** | ✅ Implemented | `Prescription`, `StatutoryRegisterEntry`, `/app/prescriptions` |
| **Double-Entry Accounting, Trial Balance, P&L, Balance Sheet** | ✅ Implemented | `AccountingAccount`, `JournalEntry`, `JournalLine`, `/app/accounting` |
| **GST Summary & HSN** | ✅ Implemented | `GET /gst/summary` |
| **OCR & Invoice Draft Extraction** | ✅ Implemented | `DocumentIngestionJob`, `services/ocr-service`, `approve-to-grn`, `/app/documents` |
| **AI Assistant & BI Forecasting** | ✅ Implemented | `apps/api/src/modules/ai/*`, `AiQueryLog`, `/app/assistant`, `/app/analytics` |
| **Legacy ERP Migration Backend & Staging** | ✅ Implemented (Real fixtures 🟡) | `migration-agent.controller.ts`, `migration.controller.ts`, `MigrationSession`, `/app/migration` |
| **Public Portal (Search, Compare, About, Pricing, Safety)** | ✅ Implemented | `apps/web/src/app/public/*` (`about`, `pricing`, `conditions`, `safety-notices`, `legal`) |
| **Developer Control Portal** | ✅ Implemented | `apps/web/src/app/platform/*` (dashboard, orgs, credential manager, catalog, users, audit logs) |
| **Subscription Plans, Limits & Trial Editor** | ✅ Implemented | `PLAN_LIMITS` + `PATCH /platform/organizations/:id/subscription` + user-cap enforcement |
| **Automated Payment Gateway (Razorpay)** | 🟡 Boundary / Config Needed | Deferred until Rushimuni Technologies legal registration |
| **Gmail OAuth & Forwarding Inbox** | 🟡 Boundary / Config Needed | `EmailIntegrationConfig`, `GET /integrations/gmail/oauth-url` |
| **WhatsApp Business API** | 🟡 Boundary / Config Needed | `WhatsAppMessageLog`, `/integrations/whatsapp/*` |
| **Legal, IP, Watermarks, SEO & `llms.txt`** | ✅ Implemented (Legal review 🟡) | `/privacy-policy`, `/terms-and-conditions`, `/copyright`, `branding.ts`, `seo.ts`, `sitemap.ts`, `robots.ts` |
| **Global Loading Skeletons, `Ctrl+K`, Mobile Drawer** | ✅ Implemented | `packages/ui`, `command-palette.tsx`, `pharmacy-shell.tsx` |
| **Encrypted Backups & WAL/PITR Drill** | ✅ Implemented (Cloud DR 🟡) | Verified locally; production offsite cloud storage configured at deployment |
| **Subdomain Routing (`app.` / `admin.`)** | 🔵 Post-Launch / Expansion | Currently Option A (path-based); Option B deferred by product owner |
| **Public Portal Google OAuth** | 🔵 Post-Launch / Expansion | Deferred next milestone |

---

## 3. Open-Source & Public Medicine Data Policy

MedRishi integrates **legitimately licensed public-domain and open datasets** into its catalog (with **zero stale prices imported** from community CSV dumps — pharmacy billing always uses the real printed-strip Batch MRP entered at GRN):

### Active / Loaded Today
1. **`junioralive/Indian-Medicine-Dataset` (MIT License)** — **242,350 active Indian brands**, 7,710 companies, exact salt compositions, usage summaries & side effects (discontinued skipped; prices excluded; credited in `THIRD_PARTY_NOTICES.md`).
2. **OpenFDA Drug NDC API** (`https://api.fda.gov/drug/ndc.json`) — U.S. public domain (CC0), no key required (127 sample rows currently loaded; optional cleanup to 100% India-only queued).
3. **NIH NLM RxNorm / RxNav REST API** (`https://rxnav.nlm.nih.gov/REST/`) — Public domain chemical/RxCUI reference, no key required.
4. **NIH NLM DailyMed SPL API** (`https://dailymed.nlm.nih.gov/dailymed/services/v2/`) — Public domain SPL reference, no key required.
5. **NCBI PubChem PUG REST API** (`https://pubchem.ncbi.nlm.nih.gov/rest/pug/`) — Public domain compound CID/formula/weight reference, no key required.

### Queued for Later (India-First Data Expansions)
1. **Jan Aushadhi (PMBJP) Basket** (~2,400+ official govt. generic medicines with PMBJP codes) — match official affordable Indian generic equivalents inside **Find Similar Medicines**.
2. **NLEM 2022 (Official Govt. PDF)** (`nhsrcindia.org` / `nppa.gov.in`) — tag verified `isNlemScheduled = true` flags on matching Indian essential salts.
3. **CDSCO Banned FDC Notifications** (`cdsco.gov.in`, Section 26A gazettes) — accurately flag prohibited combinations with official gazette references.
4. **ICD-11 / WHO Condition Ontology + ICMR STWs** — expand educational disease-to-medicine-category reference guides.
5. **Remove 127 US OpenFDA Retail Product Rows** (optional) — keep searchable brand list 100% Indian.
6. **WHO ATC Classification & PubMed Literature Citations** — cleaner therapeutic-class grouping and evidence links.
7. **ABDM Drug Registry** (`drugregistry.abdm.gov.in`, post-registration) — official NHA canonical Indian drug IDs.
8. **Google Cloud Storage (`asia-south1` Mumbai for DPDP India data residency)** — prescriptions, OCR invoices, generated reports, encrypted `.dump.enc` backups, and raw CSV/JSON archives (keeping PostgreSQL/Supabase for live searchable data).

**Safety Rule:** No external API or AI model may bypass human curation when publishing new unverified records, and community CSV prices are never used as live billing prices.
