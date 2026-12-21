# Project Status (PROJECT_STATUS.md)

**Last Updated:** 2026-12-21  
**Current Release:** **`v1.0.0-rc.1` — FIRST CORE RELEASE CANDIDATE (SCOPE FROZEN)**  
See [MEDRISHI_RELEASE_READINESS_REPORT.md](MEDRISHI_RELEASE_READINESS_REPORT.md) for verified workflows, pilot gates, and post-launch backlog.

---

## Phase Progress Summary

| Phase | Name | Status | Evidence / Notes |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Project Discovery | **COMPLETE** | Workspace & Windows 11 / Node v24.21.0 / pnpm 12.21.0 / Docker 29.10.1 verified. |
| **Phase 1** | Research & Architecture | **COMPLETE** | 17 specification documents authored and decisions approved. |
| **Phase 2** | Foundation & Platform Core | **COMPLETE** | Monorepo, Git, Docker Postgres 16 + Redis 7, Prisma multi-schema, RLS, Platform & Tenant Auth isolation, 8-role/18-permission RBAC, immutable audit trail, Developer Control Center UI, Pharmacy Admin shell. |
| **Phase 3** | Core Pharmacy Operations & Offline POS | **COMPLETE** | Tenant Medicine Master, Batch FEFO allocation, append-only `stock_movements` ledger, inter-branch transfers, Suppliers & GRN, DPDP-aware Customers, Indian GST HSN POS + Sales Returns, IndexedDB Offline POS Outbox + Sync Reconciliation, Schedule H1/X/NDPS registers, Trial Balance & GSTR-1/3B summary. |
| **Phase 4** | Global Medicine DB & Intelligence Engine | **COMPLETE** | Canonical `catalog` schema with PostgreSQL RLS write-isolation, SHA-256 `composition_signature_hash` normalizer, Curator Approval Queue (`/platform/catalog`), honest DrugSetu/MIMS provider boundary, 4-Category Medicine Intelligence Search (`/app/intelligence`), Side-by-Side Comparison, and 1-click Tenant Master Import. |
| **Phase 5** | Document Intelligence, OCR & Gmail/WhatsApp | **COMPLETE** | Python FastAPI OCR sidecar (`services/ocr-service`), Document Ingestion & Pending GRN Drafts with SHA-256 duplicate blocking & human approval (`/app/documents`), Prescription Capture & Registered Pharmacist Verification with allergy/duplicate-ingredient/illegible safety flags (`/app/prescriptions`), Stage 1 Dedicated Invoice-Forwarding Email + Stage 2 Gmail OAuth (`gmail.readonly`) boundary, and DPDP consent-gated WhatsApp Cloud API + `STOP` opt-out (`/app/integrations`). |
| **Phase 6** | AI Pharmacy Assistant & Forecasting | **COMPLETE** | Provider-independent `LlmRouterService` (`DETERMINISTIC_LOCAL` fallback + optional OpenAI/vLLM), Permission-aware NL Assistant (`AiAssistantService`, `ai_query_logs` with `FORCE ROW LEVEL SECURITY`), Smart Stock & BI (`SmartBiService` demand forecasts with 95% CI & assumptions, 60-day dead stock, product profitability, branch comparison), and Educational Disease Reference (`catalog.medical_condition_references` + `catalog.monographs_and_notices`). |
| **Phase 7** | Universal Windows Migration Agent | **COMPLETE** | `MigrationModule` (`migration_sessions`, `migration_staging_chunks`, `migration_imported_records` with `FORCE ROW LEVEL SECURITY`), one-time pairing tokens, idempotent resumable chunked uploads, reconciliation report with recovery classifications, transactional commit, and one-click rollback (`/app/migration`), plus Python `services/migration-worker` (read-only SQLite/CSV/Marg DBF adapters & AES-256-GCM encrypted SQLite staging). |
| **Phase 8** | Public Portal & SEO | **COMPLETE** | Unauthenticated `PublicPortalModule` (`/api/v1/public/medicines/*`, `/conditions/*`, `/safety-notices`) reading strictly from `catalog.*` with zero tenant exposure, SEO Public Portal UI (`/public`, `/public/conditions`, `/public/safety-notices`, `/robots.txt`, `/sitemap.xml`), side-by-side comparison, NPPA/MRP references, and non-prescriptive medical disclaimers. |
| **Phase 9** | Hardening, Security Audit & Launch Prep | **COMPLETE** | Helmet CSP/CORS/health readiness & error-sanitization hardening tests (`phase9.hardening.spec.ts`), automated PostgreSQL `pg_dump` + isolated `pg_restore` verification drill (`infrastructure/scripts/backup-and-verify.ps1`, `57` restored tables verified), production web Dockerfile (`infrastructure/docker/Dockerfile.web`), GitHub Actions CI (`.github/workflows/ci.yml`), and full 8-file / 28-test integration suite passing. |

---

## Active Open Risks & Deferred Items

| ID | Item | Severity | Status / Mitigation |
| :--- | :--- | :--- | :--- |
| **R-01** | **Commercial Drug DB Licensing (DrugSetu / MIMS)** | High | Adapter boundary implemented (`NOT_CONFIGURED` without key); commercial license contract required before bulk ingestion & Public Portal caching. |
| **R-02** | **Google OAuth CASA Assessment (Gmail Phase 5B)** | Medium | Stage 1 Forwarding Email is live; Stage 2 `gmail.readonly` OAuth returns `503 GMAIL_OAUTH_NOT_CONFIGURED` until Google OAuth credentials + CASA audit are provisioned. |
| **R-03** | **WhatsApp Business Cloud API Credentials** | Medium | DPDP consent gating & `STOP` opt-out are live; live Meta delivery requires `WHATSAPP_ACCESS_TOKEN` & `WHATSAPP_PHONE_NUMBER_ID`. |
| **R-04** | **Python PaddleOCR Sidecar Deployment** | Low | `services/ocr-service` FastAPI service built; CSV invoices parse natively in Node, while binary PDF/Image OCR requires running `ocr-service` (`OCR_SERVICE_URL`). |
| **R-05** | **Legacy ERP Schema Fixtures (Marg / Medisoft / SWIL)** | High | Requires sample anonymized pharmacy backups prior to Phase 7 adapter testing. |
| **R-06** | **Legal Counsel Review (Drugs Rules / DPDP / SaMD)** | High | Mandatory prior to commercial launch (Phase 9). |
