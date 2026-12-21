# Changelog (CHANGELOG.md)

All notable changes to MedRishi architecture, documentation, schemas, and software will be documented in this file.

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
