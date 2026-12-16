# Architecture Decision Records (DECISIONS.md)

This document records key architectural, data, compliance, and technology decisions made in Phase 1, including options considered, trade-offs, and concrete recommendations for unresolved choices.

---

## ADR-001: Modular Monolith Backend (NestJS + TypeScript) Over Early Microservices
- **Status:** Proposed (Recommended)
- **Context:** MedRishi spans billing, inventory, accounting, GST, medicine intelligence, OCR, Gmail/WhatsApp integrations, AI assistant, and platform control.
- **Decision:** Build a single deployable **NestJS Modular Monolith** inside a `pnpm` + `Turborepo` monorepo, with strict internal module boundaries (domain modules communicate via exported TypeScript service interfaces or typed domain events, never cross-module direct SQL table writes), plus **BullMQ workers** for asynchronous OCR, email ingestion, sync, and AI indexing, and an optional lightweight **Python FastAPI sidecar** specifically for PaddleOCR / document parsing.
- **Reasoning:** Avoids distributed transaction complexity during ACID billing/inventory commits while preserving clean extractability if OCR or AI workers need independent GPU/CPU scaling later.

## ADR-002: Strictly Separated Authentication Domains (Platform vs Tenant vs Public)
- **Status:** Accepted
- **Context:** Platform developers must manage the SaaS without ever gaining silent access to private pharmacy prescriptions, patient PII, or financials.
- **Decision:** Separate authentication tables, JWT signing keys/audiences, session stores, and API route prefixes (`/api/platform/*` vs `/api/app/*` vs `/api/public/*`). Platform operators never receive tenant JWTs. Any emergency support access requires explicit tenant owner time-bound approval token + immutable audit log.

## ADR-003: Dual-Layer Tenant Isolation (Application Context + PostgreSQL RLS)
- **Status:** Accepted
- **Context:** Multi-tenant healthcare/pharmacy data faces severe legal penalties (DPDP Act up to ₹250 Cr) if cross-tenant leakage occurs.
- **Decision:** Every tenant-scoped table carries `organization_id` (and `branch_id` where branch-scoped). NestJS middleware extracts tenant identity from verified JWT/API context, opens a Prisma/PostgreSQL transaction, sets `SET LOCAL app.current_organization_id = '<uuid>'`, and enforces PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`) on all tenant tables. Global Medicine tables live in a separate `catalog` schema with read-only access to tenants and write access restricted to verified Platform Curation workflows.

## ADR-004: Offline-Capable POS Runtime (PWA + Desktop Wrapper)
- **Status:** Proposed (Recommendation Requires Confirmation)
- **Options:**
  1. **Browser-only PWA (IndexedDB / SQLite-Wasm OPFS)** — Zero install, works everywhere, but limited thermal printer support (WebUSB/WebSerial requires user prompts & driver quirks on Windows) and lower storage quota ceilings.
  2. **Tauri Desktop Shell (for POS counters) + Shared Next.js Web App (for Admin/Mobile/PWA)** — Uses the exact same React/TypeScript POS UI, backed locally by native SQLite (`better-sqlite3` or Rust `sqlx`/SQLite) + direct USB/Serial/TCP-9100 ESC/POS thermal printing + seamless fallback to PWA IndexedDB on tablets.
- **Recommendation:** Adopt **Shared React POS UI + Transactional Outbox Sync Engine**, delivered both as a **Responsive PWA (IndexedDB/Dexie)** for mobile/tablet and a **lightweight Desktop POS Bridge / Tauri Desktop App** for Windows counter terminals requiring silent 1-click ESC/POS thermal printing, barcode scanner HID/serial, and multi-day offline durability.

## ADR-005: Global Medicine Data Acquisition & Licensing Strategy
- **Status:** Proposed (Recommendation Requires Legal/Commercial Sign-off)
- **Decision:** Never scrape consumer e-pharmacies or treat web search as authoritative. Combine:
  1. **Official Public Regulatory Feeds** (CDSCO approved drugs/FDCs/banned lists, NPPA ceiling prices, NLEM 2022) via scheduled ingestion + human review.
  2. **Commercial Licensed Indian Drug Database API** (primary candidate: **DrugSetu** Growth/Professional tier for Indian pack/composition/MRP/interactions; evaluate **MIMS/CIMS India** for clinical DDI/allergy checking).
  3. **Canonical Normalization Engine** decomposing every product into `active_ingredients`, `salt_forms`, `strength_numerator/denominator`, `dosage_form`, `release_type`, `route`, `manufacturer`, `marketer`, and `product_pack` (`gtin`/`ean`).
- **Pending Commercial Check:** Confirm with DrugSetu licensing whether local PostgreSQL caching/indexing for the Public Portal requires an Enterprise/Redistribution license addendum (Starter/Growth APIs prohibit unauthorized wholesale database cloning without explicit contractual rights).

## ADR-006: Gmail Integration Phasing (Forwarding Email Day-1 + OAuth CASA-Ready)
- **Status:** Proposed (Recommended)
- **Context:** Requesting `gmail.readonly` for backend invoice fetching triggers Google Restricted Scope Verification and an annual third-party **CASA AL1/AL2 security audit** ($499–$9,000+/yr + 2–4 weeks lead time).
- **Decision:** Ship **Phase 5A: Dedicated Tenant Invoice-Forwarding Address** (`invoices+<hmac-token>@ingest.medrishi.in`) immediately with zero CASA delay, allowing pharmacies to auto-forward distributor emails via a simple Gmail filter. Simultaneously build **Phase 5B: Official Gmail OAuth (`gmail.readonly`)** behind strict encryption, minimal retention, and OWASP hardening so CASA certification can be completed smoothly at commercial launch.

## ADR-007: Universal Windows Migration Agent Stack
- **Status:** Proposed (Recommended)
- **Context:** Legacy Indian pharmacy systems use heterogeneous stacks: Marg ERP (`.dbf` xBase + proprietary files + UI), SWIL RetailGraph (MS SQL Server + .NET), Medisoft India (embedded/local DBs, Firebird/Access). Host inspection confirmed Python `3.14` is available while `.NET SDK` is absent.
- **Decision:** Build the Windows Migration Agent using a **Tauri (or Electron) lightweight wizard UI + bundled Python Worker (`3.12+` embedded)** containing:
  - Direct read-only DB adapters: `dbfread` (Marg DBF), `pyodbc` (MS SQL Server, MS Access), `fdb` (Firebird), `pymysql`, `sqlite3`.
  - Desktop RPA & OCR fallback: `pywinauto` (`win32` + `uia` backends) + `PaddleOCR`/`RapidOCR` (ONNX) for custom-drawn legacy grids.
  - Local encrypted SQLCipher/SQLite staging DB with chunked, idempotent, resumable upload to MedRishi Cloud Migration Staging API.

## ADR-008: Clinical Decision Support & SaMD Regulatory Boundary
- **Status:** Accepted
- **Context:** Under India's Medical Devices Rules, 2017, software providing autonomous diagnosis or patient-specific treatment recommendations can be classified as Class B/C/D Software as a Medical Device (SaMD), requiring CDSCO licensing & ISO 13485 QMS.
- **Decision:** Strictly separate **Educational Reference** (Public Portal & disease guides), **Pharmacist Reference Intelligence** (exact composition lookup, 4-category search, side-by-side comparison, rule-based allergy/duplicate-ingredient/DDI flags backed by verified licensed reference data), and **Clinical Decision Support** (explicitly excluded from v1 until dedicated regulatory clearance). Never allow AI to prescribe, diagnose, or authorize substitution.

## ADR-009: Hybrid Search Architecture (PostgreSQL FTS + Meilisearch + pgvector)
- **Status:** Proposed (Recommended)
- **Decision:**
  - **PostgreSQL FTS + `pg_trgm`** for transactional POS exact/prefix/barcode/batch lookups (zero external dependency during POS outages).
  - **Meilisearch** for ultra-fast typo-tolerant Global Medicine search, composition facet filtering, and Public Portal SEO search.
  - **`pgvector`** inside PostgreSQL for AI Pharmacy Assistant RAG embeddings and semantic medicine/document matching (avoids adding a separate vector DB service).
