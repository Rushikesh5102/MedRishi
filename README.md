# MedRishi — Next-Generation Pharmacy Management & Medicine Intelligence Platform

> **Status:** Phases 0–9 Engineering Implemented & Independently Audited — **READY FOR INTERNAL TESTING** (see [PROJECT_STATUS.md](PROJECT_STATUS.md) and [ENGINEERING_AUDIT_REPORT.md](ENGINEERING_AUDIT_REPORT.md) for open security, integration & compliance gates before pilot/commercial launch)  
> **Target Market:** India Pharmaceutical Retail & Multi-Branch Pharmacy Chains (International-ready modular core)

## Quick Start (Local Development)

### Prerequisites
- Node.js >= 22 (verified on `v24.21.0`)
- `pnpm` >= 10 (verified on `12.21.0`)
- Docker Desktop (verified on `29.10.1`)

### 1. Configure Environment & Start Infrastructure
```powershell
powershell -ExecutionPolicy Bypass -File .\infrastructure\scripts\generate-dev-env.ps1
pnpm infra:up
```

### 2. Install, Migrate, Apply PostgreSQL RLS & Seed
```powershell
pnpm install
pnpm --filter @medrishi/types build
pnpm --filter @medrishi/shared build
pnpm --filter @medrishi/db db:generate
pnpm --filter @medrishi/db db:migrate:deploy
pnpm --filter @medrishi/db db:apply-rls
pnpm --filter @medrishi/db db:seed
```

### 3. Run Application & Tests
```powershell
pnpm dev                 # Starts NestJS API (:4000) & Next.js Web (:3000)
pnpm test                # Unit tests
pnpm test:integration    # PostgreSQL + Redis integration & tenant-isolation tests
pnpm build               # Full monorepo production build
pnpm typecheck           # Strict TypeScript checks across all packages
```

**Default Local Dev Bootstrap Credentials (seeded by `db:seed` — change or override via env):**
- Developer Control Center (`/platform/login`): `platform-admin@medrishi.local` / `MedRishi@Platform2026!`
- Pharmacy Admin (`/app/login`): `owner@arogyaseva.local` / `MedRishi@Pharmacy2026!`

MedRishi is a multi-tenant, compliance-first SaaS operating system for pharmacies combining **offline-capable high-speed POS & inventory control**, **exact-composition Medicine Intelligence**, **document/email OCR automation**, **permission-aware AI assistance**, **zero-spreadsheet legacy software migration**, and a **public SEO medicine & educational reference portal**.

---

## Core Architectural Principle

**Deterministic Pharmacy Operations First:** Billing, FEFO batch deduction, GST tax calculation, statutory Schedule H/H1/X/NDPS registers, and inventory ledgers operate with full ACID reliability and offline resilience — **never** depending on AI services, external drug APIs, or continuous internet connectivity. AI and external integrations enhance workflows asynchronously and always require human authorization before mutating inventory, financial ledgers, or dispensing records.

---

## Three Strictly Isolated Application Experiences

| Experience | Audience | Auth & Isolation Boundary | Primary Responsibilities |
| :--- | :--- | :--- | :--- |
| **Developer Control Center** | Platform engineers & designated platform ops | Separate IdP/auth domain (`platform_users`), hardware MFA, zero unrestricted tenant data access (audited break-glass only) | Tenant lifecycle, subscriptions, global medicine curation/approval, AI/API routing, feature flags, health/backup/security monitoring |
| **Pharmacy Administration & POS Portal** | Pharmacy owners, pharmacists, managers, cashiers, accountants | Tenant-isolated auth (`tenant_users`) + PostgreSQL Row-Level Security (`app.current_tenant_id`) + branch scoping + granular RBAC | High-speed offline-capable POS, FEFO inventory, purchases/GRN, GST/accounting, Rx verification, Schedule H1/X registers, Gmail/OCR, AI assistant, reports |
| **Public Medicine Portal** | Patients, consumers, general public (no login required) | Public read-only API over verified global medicine & educational tables only (`public_medicine_views`); **zero** tenant/inventory/Rx exposure | Medicine/salt/brand/barcode search, side-by-side comparison, NPPA/MRP reference, educational disease info, official safety notices |

---

## Repository & Documentation Map

### Root Governance & Tracking
- [PROJECT_STATUS.md](PROJECT_STATUS.md) — Current phase, completed milestones, open risks, and readiness gates.
- [ROADMAP.md](ROADMAP.md) — Phased delivery plan (Phases 0–9) and exit criteria.
- [DECISIONS.md](DECISIONS.md) — Architecture Decision Records (ADRs) with trade-offs and recommendations.
- [CHANGELOG.md](CHANGELOG.md) — Chronological record of project specifications, schema migrations, and releases.

### Technical & Compliance Specifications (`docs/`)
- [PRD.md](docs/PRD.md) — Product Requirements Document across all 3 portals, 22 admin modules, AI, and migration.
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — Modular monolith architecture, offline POS sync engine, AI RAG boundaries, and deployment topology.
- [DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) — Multi-tenant PostgreSQL schema, Global Medicine vs Tenant Inventory separation, immutable ledgers, RLS, and ER diagrams.
- [API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) — REST API contracts, idempotency standards, auth headers, pagination, and error envelopes.
- [SECURITY.md](docs/SECURITY.md) — Threat model, tenant isolation, RLS, RBAC matrix, encryption, secrets, and audit logging.
- [COMPLIANCE.md](docs/COMPLIANCE.md) — Indian regulatory mapping (Drugs Rules 1945, Pharmacy Practice Regs 2015, NDPS, GST, DPDP Act/Rules, MDR SaMD).
- [MEDICINE_DATA_STRATEGY.md](docs/MEDICINE_DATA_STRATEGY.md) — Authorized Indian data sources (CDSCO, NPPA/NLEM, DrugSetu, CIMS/MIMS), licensing, normalization, and sync engine.
- [DATA_MIGRATION_STRATEGY.md](docs/DATA_MIGRATION_STRATEGY.md) — Universal Windows Migration Agent for Marg ERP, Medisoft, SWIL/RetailGraph (5 extraction methods, reconciliation, rollback).
- [INTEGRATION_DOCUMENTATION.md](docs/INTEGRATION_DOCUMENTATION.md) — Gmail API (OAuth/CASA + forwarding fallback), WhatsApp Cloud API (DPDP/DLT), OCR, thermal printers, and GST IRP.
- [TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md) — Unit, integration, tenant-isolation, offline conflict-sync, concurrency, migration recovery, and load testing.
- [DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) — Monorepo build, Docker Compose local stack, cloud IaC, CI/CD, and zero-downtime migration runbooks.
- [BACKUP_AND_RECOVERY.md](docs/BACKUP_AND_RECOVERY.md) — 3-2-1 backup architecture, RPO/RTO targets, PITR, automated verification, and DR drills.

---

## Local Development Environment (Discovered in Phase 0)

| Component | Local Status | Target Role |
| :--- | :--- | :--- |
| Host OS | Windows 11 (x64, `10.0.26300`) | Dev workstation & Migration Agent target OS |
| Node.js / pnpm | `v24.21.0` / `12.21.0` | Next.js + NestJS + TypeScript monorepo |
| Python | `3.14.7` | OCR / AI worker & Windows Migration Agent worker |
| Docker | `29.10.1` (Linux containers) | Local PostgreSQL 16+, Redis, Meilisearch, MinIO |
| PostgreSQL CLI / .NET SDK | Not installed globally | Run Postgres via Docker; evaluate Tauri+Python vs .NET for Migration Agent |
