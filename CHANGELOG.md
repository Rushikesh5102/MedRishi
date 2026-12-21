# Changelog (CHANGELOG.md)

All notable changes to MedRishi architecture, documentation, schemas, and software will be documented in this file.

## [1.0.0-rc.1] - 2026-12-21 (Release Candidate — Final Core Development Milestone & Scope Freeze)
### Added & Verified
- **Global Loading Skeletons (`@medrishi/ui`, `@medrishi/web`):** Added 16 reusable theme-aware, `motion-reduce`-safe skeleton components, 7 App Router `loading.tsx` boundaries across `/app/*`, `/public/*`, and `/platform/*`, and component-level skeleton replacements on Dashboard, Accounting, and Purchases.
- **Purchase Returns (Debit Notes):** Implemented `POST /app/purchases/returns` (`createPurchaseReturnSchema`, `PurchasesCustomersService.createPurchaseReturn`) with `FOR UPDATE` stock validation, immutable `PURCHASE_RETURN` `stock_movements`, supplier payable reduction, balanced double-entry journal (`2000 AP Dr = 1200 Inventory Cr + 1300 Input GST Cr`), and audit event.
- **Physical Stock Counting:** Added **Stock Count** tab on `/app/inventory` comparing System vs Physical quantities with real-time variance badges and authorized immutable `ADJUSTMENT_AUDIT` ledger posting.
- **Sales Return Quarantine / Disposition:** Extended `createSalesReturnSchema` and `PosService.createSalesReturn` with `RESTOCKABLE | QUARANTINED | DAMAGED | EXPIRED | NON_RESTOCKABLE` disposition; non-restockable returns never increment sellable stock and `QUARANTINED` flags the batch.
- **Release Readiness Report:** Created `MEDRISHI_RELEASE_READINESS_REPORT.md` and froze v1.0.0-rc.1 core scope for controlled single-pharmacy pilot preparation.

## [0.10.0] - 2026-12-21 (Phase 10 — Dashboard v2, Live P&L/Balance Sheet & Connected PO→GRN→POS→Return Workflow)
### Added & Fixed
- **Purchases (`@medrishi/web`):** Added **Purchase Orders** tab, **New PO** form, and **Receive GRN** conversion button passing `purchaseOrderId` to close POs transactionally upon GRN receipt.
- **End-to-End Lifecycle Test (`@medrishi/api`):** Added `apps/api/test/phase10.workflow.spec.ts` verifying Supplier → Medicine → PO (`OPEN`) → GRN (`RECEIVED`, `22` units) → POS (`5` sold) → Sales Return (`2` returned → `19` units) → Trial Balance → Balanced P&L/BS → Live Dashboard (`1/1 passed` live against Postgres 16 + Redis 7).
- **POS / Inventory / Accounting / OCR (`@medrishi/web`, `services/ocr-service`):** Added Quick Customer modal & shortcut hints (`/app/pos`), Inventory CSV export (`/app/inventory`), Journal Entries tab & Trial Balance CSV export (`/app/accounting`), and conservative `parse_unstructured_invoice_text()` for PDF/PaddleOCR (`services/ocr-service`).
- **Dashboard (`@medrishi/api`, `@medrishi/web`):** Fixed multi-branch `branchComparison` scoping bug; added live `todayTransactionCount`, `monthlyPurchasesTotal`, `pendingApprovals` (OCR drafts, Rx awaiting pharmacist, offline reconciliation), and `fastMovingMedicines` top-5 panel; made all alert and approval cards clickable `<Link>` actions.
- **Accounting (`@medrishi/api`, `@medrishi/web`):** Added `GET /api/v1/app/accounting/financial-statements` computed from immutable double-entry `journal_lines` and added a live **P&L & Balance Sheet** tab to `/app/accounting`.

## [0.9.6] - 2026-12-21 (Phase 9.6 — Playwright E2E, Isolated WAL/PITR Drill & Regulatory Review Package)
### Added & Verified
- **Playwright Browser E2E:** Added `playwright.config.ts` and `e2e/medrishi.spec.ts` (`@playwright/test 1.66.1`); **5/5 tests passed live in Google Chrome (`7.8s`)**.
- **PostgreSQL 16 WAL/PITR Drill:** Verified isolated `pg_basebackup` + WAL archiving (`5` segments) + recovery-to-target-time (`2026-12-21 11:14:58.09815+00`): `BEFORE_TARGET` present, `AFTER_TARGET` absent.
- **Python Migration Worker:** Added synthetic Marg UTF-8-BOM CSV + crash/resume encrypted staging test; **`3/3` pytest tests passed**.
- **Regulatory Package:** Created `docs/REGULATORY_REVIEW_PACKAGE.md` and `PHASE_9_6_FINAL_REPORT.md`.

## [0.9.5] - 2026-12-21 (Phase 9.5 — Dependency Remediation, Backup Encryption & OCR/CI Hardening)
### Changed & Hardened
- Upgraded `zod` `^3.24.2` → `^4.6.7`, `vitest` `^3.1.1` → `^4.1.12`, and added `postcss: "^8.5.35"` override (`pnpm audit`: `17 → 7`, `0` critical, `0` runtime high).
- Upgraded `infrastructure/scripts/backup-and-verify.ps1` with AES-256-GCM encryption + wrong-key/tamper negative tests (`57` tables restored).
- Hardened `services/ocr-service/app/main.py` (Bearer auth, 10 MB cap, magic bytes, uncertainty warnings) and `.github/workflows/ci.yml` (migrations, RLS, integration, pytest, critical audit gate).
- Added reproducible `services/migration-worker/.venv` + `pyproject.toml`, `docs/DISASTER_RECOVERY.md`, and `PHASE_9_5_FINAL_REPORT.md`.

## [0.9.0] - 2026-12-21 (Phase 9 — Hardening, Backup Verification & Production Launch Prep)
### Added
- **Infrastructure & CI:** Added `infrastructure/scripts/backup-and-verify.ps1` (automated `pg_dump -Fc`, SHA-256 checksum, `pg_restore --list`, and isolated temporary DB restore verification), `infrastructure/docker/Dockerfile.web`, and `.github/workflows/ci.yml`.
- **Hardening Tests:** Added `apps/api/test/phase9.hardening.spec.ts` (`3/3` passed) verifying Helmet CSP/Referrer-Policy, strict CORS origin blocking, `/health/ready` (PostgreSQL + Redis), and unauthenticated/malformed UUID error sanitization. Total suite: `8/8` integration test files (`28/28` tests) and `9/9` unit tests passing.

## [0.8.0] - 2026-12-21 (Phase 8 — Public Portal & SEO)
### Added
- **Backend (`@medrishi/api`):** Added `PublicPortalModule` (`PublicPortalService`, `PublicPortalController`) exposing unauthenticated `/api/v1/public/medicines/search`, `/medicines/packs/:packId`, `/medicines/compare`, `/conditions`, `/conditions/:slug`, and `/safety-notices` strictly over `catalog.*` with zero tenant schema access.
- **Frontend (`@medrishi/web`):** Activated the Public Medicine Portal card on `/`, added `/public`, `/public/conditions`, `/public/safety-notices`, `/robots.txt`, and `/sitemap.xml` (`36` Next.js static/dynamic routes).
- **Tests:** Added `apps/api/test/phase8.integration.spec.ts` (`2/2` passed; total `25/25` integration tests and `9/9` unit tests passing).

## [0.7.0] - 2026-12-21 (Phase 7 — Universal Windows Migration Agent & Reconciliation)
### Added
- **Database (`@medrishi/db`):** Prisma migration `20261221103002_phase7_migration_agent` adding `migration_sessions`, `migration_staging_chunks`, and `migration_imported_records` with `FORCE ROW LEVEL SECURITY` and `SECURITY DEFINER` pairing/agent token lookup functions.
- **Backend (`@medrishi/api`):** Added `MigrationModule` (`MigrationService`, `MigrationController`, `MigrationAgentController`) implementing one-time pairing codes, idempotent resumable chunked uploads, reconciliation reports, human-approved transactional commit, and one-click rollback preserving append-only `stock_movements`.
- **Python Worker (`services/migration-worker`):** Implemented read-only ERP detector, CSV/SQLite/Marg `.dbf` adapters, AES-256-GCM encrypted SQLite staging store (`EncryptedStagingStore`), HTTPS chunk uploader, and `pytest` unit tests.
- **Frontend (`@medrishi/web`):** Added `/app/migration` Data Migration Centre wizard (`31` Next.js routes).
- **Tests:** Added `apps/api/test/phase7.integration.spec.ts` (`1/1` passed; total `23/23` integration tests and `9/9` unit tests passing).

## [0.6.0] - 2026-12-21 (Phase 6 — AI Pharmacy Assistant, Smart Stock BI & Educational Disease Reference)
### Added
- **Database (`@medrishi/db`):** Prisma migration `20261221094725_phase6_ai_assistant_bi_reference` adding `catalog.medical_condition_references`, `catalog.monographs_and_notices` (platform-curated RLS), and `tenant.ai_query_logs` (`FORCE ROW LEVEL SECURITY`), plus seeded Indian educational clinical references and CDSCO/NPPA/PCI regulatory monographs.
- **Backend (`@medrishi/api`):** Added `AiModule` (`LlmRouterService`, `AiAssistantService`, `SmartBiService`, `DiseaseReferenceService`, `AiController`) supporting permission-aware read-only NL queries, grounded citations, `DETERMINISTIC_LOCAL` fallback, 95% CI demand forecasting, 60-day dead stock, profitability, branch comparisons, and non-prescriptive condition search.
- **Frontend (`@medrishi/web`):** Added `/app/assistant`, `/app/analytics`, and `/app/conditions` pages (`30` Next.js routes).
- **Tests:** Added `apps/api/test/phase6.integration.spec.ts` (`3/3` passed; total `22/22` integration tests and `9/9` unit tests passing).

## [0.5.0] - 2026-12-19 (Phase 5 — Document Intelligence, OCR & Email/Messaging Automation)
### Added
- **OCR Sidecar (`services/ocr-service`):** FastAPI service with CSV/XLSX/PDF extraction and optional PaddleOCR support.
- **Database (`@medrishi/db`):** Prisma migration `20261218230950_phase5_document_ocr_integrations` adding `document_ingestion_jobs`, `prescriptions`, `email_integration_configs`, and `whatsapp_message_logs` with `FORCE ROW LEVEL SECURITY`.
- **Backend (`@medrishi/api`):** `AutomationModule` (`DocumentIntelligenceService`, `PrescriptionService`, `IntegrationsService`, `AutomationController`) with SHA-256 duplicate blocking, human-approved GRN posting, Registered Pharmacist Rx verification, Stage 1 email forwarding + Stage 2 Gmail OAuth boundary, and DPDP-gated WhatsApp delivery + `STOP` opt-out.
- **Frontend (`@medrishi/web`):** Added `/app/documents`, `/app/prescriptions`, and `/app/integrations` pages (`27` Next.js routes).
- **Tests:** Added `apps/api/test/phase5.integration.spec.ts` (`3/3` passed; total `19/19` integration tests and `9/9` unit tests passing).

## [0.4.0] - 2026-12-17 (Phase 4 — Global Medicine Database & Intelligence Engine)
### Added
- **Composition Normalizer (`@medrishi/shared`):** `normalizeInnName()`, `standardizeStrength()`, and Web Crypto SHA-256 `computeCompositionSignature()` for deterministic exact composition matching.
- **Database (`@medrishi/db`):** Prisma migration `20261217133714_phase4_global_medicine_catalog` creating the `catalog` schema (`active_ingredients`, `salt_forms`, `generic_formulations`, `formulation_ingredients`, `manufacturers`, `medicine_products`, `medicine_packs`, `source_provenance`, `ingestion_candidates`) with PostgreSQL RLS restricting writes to `app.current_catalog_curation = 'PLATFORM'`.
- **Backend (`@medrishi/api`):** `CatalogService` & `PlatformCatalogController` (`/api/v1/platform/catalog/*`), `MedicineIntelligenceService` & `MedicineIntelligenceController` (`/api/v1/app/medicines/intelligence/*` — 4-category search, side-by-side comparison, 1-click tenant import).
- **Frontend (`@medrishi/web`):** Developer Control Center Global Catalog & Verification Queue (`/platform/catalog`) and Pharmacy Medicine Intelligence 4-category search + comparison UI (`/app/intelligence`).
- **Tests:** Added canonical composition unit test in `@medrishi/shared` (`6/6` passed) and `apps/api/test/phase4.integration.spec.ts` (`3/3` passed; total `16/16` integration tests passing).

## [0.3.0] - 2026-12-17 (Phase 3 — Core Pharmacy Operations & Offline POS)
### Added
- **Shared Calculators (`@medrishi/shared`):** Isomorphic Web Crypto `generateUuidV7()`, `calculateGstInclusiveLine()`, `calculateEffectivePurchaseUnitCost()`, `allocateFefoBatches()`, and `DEFAULT_CHART_OF_ACCOUNTS`.
- **Database (`@medrishi/db`):** Prisma migration `20261217052110_phase3_core_operations` adding `tenant_medicines`, `inventory_batches`, append-only `stock_movements`, `suppliers`, `supplier_payments`, `purchase_orders`, `grns`, `customers`, `sales_invoices`, `sales_payments`, `sales_returns`, `credit_notes`, `idempotency_keys`, `stock_transfers`, append-only `statutory_register_entries`, `accounting_accounts`, and append-only `journal_entries`/`journal_lines` — all protected by `FORCE ROW LEVEL SECURITY` and PostgreSQL immutability triggers.
- **Backend (`@medrishi/api`):** `InventoryService`, `PurchasesCustomersService`, `PosService`, `AccountingService`, and upgraded `TenantAdminService.getDashboard` live KPIs; row-level `SELECT ... FOR UPDATE` concurrency safety; Schedule H1/X/NDPS and Form 20F/21/NDPS licence gating; idempotent offline batch sync with `RECONCILE_REQUIRED` oversell alerting.
- **Frontend (`@medrishi/web`):** IndexedDB offline POS store (`offline-pos.ts`) with local snapshot cache, draft recovery, and automatic outbox sync; 80mm/A4 GST tax invoice print modal; POS counter (`/app/pos`), Medicines (`/app/medicines`), Inventory & Transfers (`/app/inventory`), Purchases & GRN (`/app/purchases`), Suppliers (`/app/suppliers`), Customers & DPDP Consent (`/app/customers`), GST & Statutory Registers (`/app/accounting`), and Branch Drug Licences (`/app/branches`).
- **Tests:** Expanded unit tests (`5/5` in `@medrishi/shared`, `3/3` in `@medrishi/api`) and added `apps/api/test/phase3.integration.spec.ts` covering GRN free qty, FEFO, MRP cap, Schedule H1/X gating, concurrent dual-cashier last-unit race condition, offline sync & oversell reconciliation, sales returns, branch transfers, trial balance, and cross-tenant/immutability enforcement.

## [0.2.0] - 2026-12-17 (Phase 2 — Production Foundation)
### Added
- **Monorepo & Tooling:** Initialized Git (`main`), `pnpm` workspaces + Turborepo (`apps/web`, `apps/api`, `apps/desktop` scaffold, `apps/public-portal` scaffold, `services/migration-worker` scaffold, `packages/{types,validation,config,shared,ui,db}`).
- **Docker Infrastructure:** Added `docker-compose.yml` for `pgvector/pgvector:pg16` (localhost-bound), `redis:7-alpine` (AOF + password), `infrastructure/database/init/01_init.sh` (schemas, extensions, `uuid_generate_v7()`, non-`BYPASSRLS` `medrishi_app` role), and `infrastructure/scripts/generate-dev-env.ps1`.
- **Database & RLS:** Created Prisma multi-schema (`platform`, `tenant`, `audit`), initial migration `20261216225458_init_phase2_foundation`, `rls_and_security.sql` (`FORCE ROW LEVEL SECURITY` on all tenant tables, append-only `audit.audit_events` immutability trigger & privilege revocation, minimal `SECURITY DEFINER` auth & platform summary functions), and idempotent seed script (`18` RBAC permissions, initial Platform Super Admin, sample organization `arogya-seva-pharmacy` with `8` roles).
- **Backend Foundation (`@medrishi/api`):** NestJS modular monolith with separated Platform Auth (`/api/v1/platform/auth/*`) and Tenant Auth (`/api/v1/app/auth/*`), Argon2id hashing, AES-256-GCM field encryption, TOTP MFA endpoints, refresh token rotation with family reuse detection, Redis session revocation & rate limiting, Zod validation pipe, Helmet/CORS, Tenant Context + Permissions + Branch Access guards, Developer Control Center endpoints, and Pharmacy Admin endpoints.
- **Frontend Foundation (`@medrishi/web`):** Next.js 15 App Router UI with `@medrishi/ui` component library, Developer Control Center (`/platform/*`), and Pharmacy Administration shell (`/app/*`) with branch selector, employee & custom role/permission management, and audit log viewer.
- **Automated Tests:** Unit tests (`@medrishi/shared`, `CryptoService`) and PostgreSQL/Redis integration tests (`apps/api/test/phase2.integration.spec.ts`) covering health, auth separation, cross-tenant RLS isolation, branch-restricted RBAC, refresh replay detection, and audit immutability.

## [0.1.0] - 2026-12-17 (Phase 0 & Phase 1 Blueprint)
### Added
- Completed Phase 0 discovery and Phase 1 research/architecture documentation suite (17 files).
