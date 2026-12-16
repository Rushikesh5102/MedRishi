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

### Phase 3: Core Pharmacy Operations & Offline POS (Weeks 5–10)
- Pharmacy Admin Shell + configurable Dashboard widgets.
- Suppliers, Customers (with DPDP consent flags), Medicine Master (tenant-linked), Batch inventory & immutable Stock Movement Ledger.
- Ultra-fast POS (keyboard-first, barcode scan, FEFO batch auto-pick, MRP cap check, GST HSN 3004 slabs, split Cash/UPI/Card, sales returns & credit notes, thermal ESC/POS + PDF tax invoice).
- Offline-capable POS storage (IndexedDB/SQLite) + Transactional Outbox + Idempotent Sync & conflict detection.
- Purchase Orders, Purchase Invoices, Goods Receipt Notes (GRN), Free Qty, Supplier Ledger & Payments.
- Statutory Registers (Schedule H, H1, X, NDPS) + Double-entry Basic Accounting + GSTR-1/3B export & B2B e-Invoice IRN adapter.

### Phase 4: Global Medicine Database & Intelligence Engine (Weeks 11–14)
- Canonical Global Medicine Schema (`catalog` schema: ingredients, salts, formulations, brands, manufacturers, packs, GTINs, regulatory tags).
- Ingestion & Synchronization Engine (CDSCO/NPPA/NLEM parsers + DrugSetu adapter + human verification queue in Developer Control Center).
- Exact Composition Matching & 4-Category Search Engine (In Inventory / Global Not Stocked / Related Composition / Therapeutic Alternatives with substitution guardrails).
- Side-by-side Medicine Comparison & Meilisearch indexing.

### Phase 5: Document Intelligence, OCR & Email/Messaging Automation (Weeks 15–18)
- Python PaddleOCR / PDF / Excel extraction pipeline + structured LLM extraction with field-level confidence scores.
- Purchase Invoice OCR → Global Medicine Matching → Pending GRN Draft → Mandatory Human Approval.
- Prescription Capture & Verification Screen (allergy/duplicate/interaction/schedule flags; never auto-rewrites illegible fields).
- Phase 5A: Dedicated Invoice-Forwarding Email (`inbound` webhook) + Phase 5B: Gmail OAuth (`gmail.readonly`) integration.
- WhatsApp Business Cloud API integration (DPDP consent-gated transactional invoices, refill reminders, opt-out handling).

### Phase 6: AI Pharmacy Assistant & Business Intelligence (Weeks 19–22)
- Provider-independent LLM Router + Permission-aware RAG (`pgvector`) + Read-only SQL/Analytics Tooling with source citations & confidence badges.
- Natural-language inventory, financial, and medicine reference queries (read-only; zero silent mutations).
- Smart Stock & BI (demand forecasting with confidence intervals, reorder suggestions, expiry risk, dead stock, brand/branch profitability).
- Educational Disease & Medical Reference Index (strictly non-prescriptive).

### Phase 7: Universal Windows Migration Agent (Weeks 23–27)
- Tauri + Python Worker Windows 10/11 desktop app (`INSTALL → DETECT → CONNECT → MIGRATE → VERIFY → START`).
- Software auto-detector & adapters: Marg ERP (DBF + SQL Executor), SWIL RetailGraph (MS SQL Server), Medisoft/others (SQLite/Access/Firebird/MySQL).
- Desktop RPA (`pywinauto`) & Screen-Grid OCR (`PaddleOCR`) fallback + Document extraction.
- Encrypted SQLCipher local staging, pause/resume checkpoints, automated field & global medicine mapping, reconciliation report, staging review, and rollback.

### Phase 8: Public Portal & SEO (Weeks 28–30)
- Separate unauthenticated Next.js SSR/ISR Public Portal (`medrishi.in` / public routes).
- Medicine, composition, brand, manufacturer, and barcode search; comparison; NPPA/MRP reference; educational disease pages; safety notices & FAQs.
- Strict schema-level isolation guaranteeing zero exposure of tenant stock, customer, Rx, or financial data.

### Phase 9: Hardening, Compliance Audit & Production Launch (Weeks 31–34)
- Multi-tenant isolation & RBAC penetration testing, OWASP ZAP / CASA pre-audit.
- Offline sync fault-injection & concurrent POS race-condition testing.
- Load testing, 3-2-1 backup & PITR disaster recovery drills.
- Formal Indian Pharmaceutical & DPDP Legal Counsel review + production deployment.
