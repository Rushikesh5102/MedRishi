# Development Roadmap (ROADMAP.md)

## Phased Execution Plan

### Phase 0: Project Discovery — *Completed*
- Workspace audit, local toolchain inspection, environment capability matrix.

### Phase 1: Research, Architecture & Blueprint — *Completed (Under Review)*
- Competitive analysis (Marg ERP, SWIL RetailGraph, Medisoft India) and open-source evaluation.
- Data source licensing & Indian regulatory assessment.
- Complete 17-document engineering specification & ER/database/API/security design.

### Phase 2: Foundation & Platform Core — *Completed*
- Initialized `pnpm` + `Turborepo` monorepo (`apps/web`, `apps/api`, `packages/*`, roadmap scaffolds for `apps/desktop`, `apps/public-portal`, `services/migration-worker`).
- Docker Compose local dev stack (`pgvector/pgvector:pg16` + `redis:7-alpine`).
- Multi-tenant database schema + initial migration + PostgreSQL `FORCE ROW LEVEL SECURITY` + non-`BYPASSRLS` runtime role (`medrishi_app`).
- Separate Auth Domains: Platform Auth (`platform_users`, TOTP MFA endpoints, rotating refresh tokens) vs Tenant Auth (`tenant_users`, MFA endpoints, session revocation).
- Organization & Branch management, `BranchLicense` & `PosTerminal` foundation models.
- Granular RBAC (18 permissions, 8 initial system roles + custom roles + branch access scoping) + append-only Audit Log (`audit.audit_events` immutability trigger).
- Developer Control Center Foundation (dashboard, system health, organization provisioning & suspension, platform operators, platform audit viewer) + Pharmacy Admin shell.

*Note: Meilisearch, MinIO, BullMQ workers, and Branch Licence CRUD UI are scheduled for Phase 3/4 alongside Inventory & Medicine Intelligence.*

### Phase 3: Core Pharmacy Operations & Offline POS — *Completed*
- Live Pharmacy Dashboard KPIs (today/monthly sales & gross profit, inventory cost/MRP valuation, low/out-of-stock, expiring/expired batches, payables/receivables, branch comparison).
- Suppliers, Purchase Orders, Goods Receipt Notes (GRN with Free Qty effective cost, batch/expiry entry, supplier payments), and DPDP-aware Customers.
- Tenant Medicine Master, Batch inventory (`inventory_batches`), immutable `stock_movements` ledger, FEFO allocation, and inter-branch stock transfers.
- Keyboard-first POS (`F2` scan/search, barcode/SKU/salt lookup, FEFO auto-pick, MRP cap check, Indian GST 0/5/12/18% CGST+SGST/IGST, split Cash/UPI/Card, sales returns & credit notes, 80mm/A4 printable GST tax invoice).
- Browser Offline POS via IndexedDB (`snapshots`, `drafts`, `outbox`) + Idempotent Sync API + `RECONCILE_REQUIRED` concurrent oversell detection.
- Append-only Statutory Registers (`SCHEDULE_H1`, `SCHEDULE_X`, `NDPS` with CSV export & branch licence Form 20/21/20F/NDPS gating) + Double-entry Accounting Trial Balance & GSTR-1/3B HSN summary.

*Note: Native Tauri ESC/POS USB thermal bridge and live GSP IRP e-Invoice signing credentials are scheduled for desktop/production hardening.*

### Phase 4: Global Medicine Database & Intelligence Engine — *Completed*
- Canonical Global Medicine Schema (`catalog` schema: `active_ingredients`, `salt_forms`, `generic_formulations` with deterministic `composition_signature_hash`, `formulation_ingredients`, `manufacturers`, `medicine_products`, `medicine_packs`, `source_provenance`, `ingestion_candidates`) with PostgreSQL RLS write-isolation.
- Ingestion & Synchronization Queue (`/platform/catalog`) with duplicate detection, human Curator Approval/Rejection workflow, CDSCO/NPPA regulatory ban flagging, and honest DrugSetu/MIMS provider configuration status.
- Exact Composition Matching & 4-Category Search Engine (`/app/intelligence`: `inInventory`, `globalNotInInventory`, `relatedCompositionMatches` with explicit salt/strength/release variance explanations, `therapeuticAlternatives` with Pharmacy Practice Regulations 2015 Reg. 4.3 non-substitution notice).
- Side-by-side Medicine Comparison (2–4 packs) and 1-click Import/Link to Pharmacy Medicine Master.

*Note: Meilisearch typo-tolerant indexing is scheduled with Phase 8 Public Portal.*

### Phase 5: Document Intelligence, OCR & Email/Messaging Automation — *Completed*
- Python FastAPI OCR sidecar (`services/ocr-service` supporting CSV/Excel/PDF text + optional PaddleOCR) plus native CSV invoice parser in NestJS.
- Purchase Invoice Ingestion (`document_ingestion_jobs`) with SHA-256 duplicate invoice blocking, automatic medicine matching, confidence/math warnings, and Pending GRN Drafts requiring human approval (`/app/documents`).
- Prescription Capture & Verification (`/app/prescriptions`) with customer allergy matching, duplicate active ingredient detection, illegible-field flagging, and strict Registered Pharmacist verification.
- Stage 1 Dedicated Branch Invoice-Forwarding Email (`invoices+<hmac>@ingest.medrishi.in`) with allowed distributor sender domain filtering + Stage 2 Gmail OAuth (`gmail.readonly` only) boundary.
- WhatsApp Business Cloud API integration (`/app/integrations`) with strict DPDP transactional vs marketing consent enforcement and instant `STOP` opt-out webhook.

### Phase 6: AI Pharmacy Assistant & Business Intelligence — *Completed*
- Provider-independent LLM Router (`LlmRouterService`) with `DETERMINISTIC_LOCAL` grounded SQL/RAG fallback and optional OpenAI/vLLM synthesis.
- Permission-aware, read-only Natural-Language Assistant (`/app/assistant`, `tenant.ai_query_logs` with `FORCE ROW LEVEL SECURITY`) with citations, confidence scores, and zero silent mutations.
- Smart Stock & BI (`/app/analytics`): moving-average demand forecasting with 95% confidence intervals, explicit assumptions, human-approval-only reorder suggestions, 60-day dead-stock detection, product profitability, and multi-branch comparison.
- Educational Disease & Medical Reference Index (`/app/conditions`, `catalog.medical_condition_references`, `catalog.monographs_and_notices`) with strict non-prescriptive regulatory disclaimers.

### Phase 7: Universal Windows Migration Agent — *Completed*
- `MigrationModule` (`tenant.migration_sessions`, `tenant.migration_staging_chunks`, `tenant.migration_imported_records` with `FORCE ROW LEVEL SECURITY`) and `/api/v1/migration-agent/*` pairing & resumable chunked upload endpoints.
- Python `services/migration-worker` (`detector.py`, read-only `adapters.py` for CSV/SQLite/Marg `.dbf`, AES-256-GCM `EncryptedStagingStore` with checkpoint resume, `uploader.py`, and `pytest` suite).
- Data Migration Centre UI (`/app/migration`) with one-time pairing code generation, domain recovery classification badges (`FULLY_RECOVERED`, `PARTIALLY_RECOVERED`, `UNAVAILABLE`), reconciliation table, human-approved commit, and one-click rollback.
- *Note: Native Tauri binary compilation, `pywinauto` RPA UI traversal, and sample legacy ERP backups (Marg/SWIL/Medisoft) remain subject to Windows desktop packaging & customer fixtures.*

### Phase 8: Public Portal & SEO — *Completed*
- Unauthenticated `PublicPortalModule` (`/api/v1/public/*`) querying strictly `catalog.*` tables with zero exposure of tenant stock, customer, prescription, or financial data.
- Public Medicine Search (`/public`), Educational Disease Reference (`/public/conditions`), Official Safety Notices & FAQs (`/public/safety-notices`), plus `robots.ts` and `sitemap.ts`.
- Side-by-side comparison, NPPA ceiling / MRP reference display, and mandatory non-prescriptive regulatory disclaimers.

### Phase 9: Hardening, Compliance Audit & Production Launch — *Completed (Engineering)*
- Automated PostgreSQL backup & isolated restore verification drill (`infrastructure/scripts/backup-and-verify.ps1`) verifying `pg_restore --list` and full schema restoration (`57` tables) before marking success.
- Production `Dockerfile.web`, GitHub Actions CI workflow (`.github/workflows/ci.yml`), and security hardening suite (`apps/api/test/phase9.hardening.spec.ts`) verifying Helmet CSP, strict CORS, `/health/ready` (PostgreSQL + Redis), and error sanitization.
- *Pending External Sign-Offs prior to Commercial Go-Live:* Formal Indian Pharmaceutical & DPDP Legal Counsel review, Google OAuth CASA Tier 2/3 assessment, and DrugSetu/MIMS commercial data licensing.
