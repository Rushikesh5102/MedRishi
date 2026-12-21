# MedRishi by Rushimuni Technologies

> **Release Candidate:** `v1.0.0-rc.1` — Core scope frozen & verified for **controlled pilot preparation**  
> **Repository:** [https://github.com/Rushikesh5102/MedRishi](https://github.com/Rushikesh5102/MedRishi)  
> **Copyright:** © 2026 Rushimuni Technologies. All rights reserved. *(Note: Rushimuni Technologies is currently pre-registration; legal policy pages intentionally retain `[PLACEHOLDER]` fields and omit `®` until formal entity & trademark registration.)*  
> **Target Market:** India Pharmaceutical Retail & Multi-Branch Pharmacy Chains (International-ready modular core)

MedRishi is a multi-tenant, compliance-first SaaS operating system for pharmacies combining **offline-capable high-speed POS & FEFO inventory control**, **exact-composition Medicine Intelligence**, **OCR invoice drafts & prescription verification**, **permission-aware AI assistance**, **double-entry GST accounting & financial statements**, **legacy ERP migration staging**, and a **public SEO medicine & educational reference portal**.

---

## Core Architectural Principle

**Deterministic Pharmacy Operations First:** Billing, FEFO batch deduction, GST tax calculation, statutory Schedule H/H1/X/NDPS registers, and immutable double-entry/stock ledgers operate with full ACID reliability and offline resilience — **never** depending on AI services, external drug APIs, or continuous internet connectivity. AI and OCR always expose uncertainty and require human authorization before mutating inventory, financial ledgers, or dispensing records.

---

## Three Isolated Portals (One Platform)

| Portal | Routes | Auth & Isolation Boundary | Capabilities |
| :--- | :--- | :--- | :--- |
| **Pharmacy Administration & POS Portal** | `/app/*` (23 pages) | Tenant-isolated JWT (`tenant_users`) + PostgreSQL `FORCE ROW LEVEL SECURITY` + branch-scoped RBAC (8 roles / 18 permissions) | Live operational dashboard, keyboard-first offline POS + quick customer modal, sales returns with quarantine disposition, medicines, FEFO batches, physical stock counts, PO → GRN conversion, purchase returns (debit notes), suppliers, customers (DPDP consent), prescriptions, accounting (Journal Entries, Trial Balance, P&L, Balance Sheet, GST HSN), Schedule H1/X/NDPS registers, AI assistant, BI analytics, migration wizard, `Ctrl+K` command palette & mobile drawer |
| **Public Medicine Portal** | `/`, `/public/*`, `/privacy-policy`, `/terms-and-conditions`, `/copyright` | **Unauthenticated** (strictly reads `verificationStatus: 'VERIFIED'` `catalog.*` records — **zero** tenant exposure) | Medicine/salt/brand/manufacturer/barcode search, NPPA/MRP references, safety notices & FAQs, plans & pricing overview, educational disease references, draft legal/IP pages, `robots.txt`, `sitemap.xml`, `llms.txt`, JSON-LD structured data |
| **Developer Control Center** | `/platform/*` (7 pages) | Separate Platform JWT domain (`platform_users`) + TOTP MFA + Redis revocation (zero tenant PII access) | Organization provisioning & suspension, platform operators, global medicine catalogue curation queue, system health & audit logs |

---

## Quick Start (Local Development)

### Prerequisites
- Node.js >= 22 (verified on `v24.21.0`)
- `pnpm` >= 10 (verified on `12.21.0`)
- Docker Desktop (verified on `29.10.1`)
- Python 3.11+ *(optional, for `services/migration-worker` & `services/ocr-service`)*

### 1. Configure Environment & Start Local Infrastructure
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
pnpm test                # Unit tests (Vitest 4)
pnpm test:integration    # Live PostgreSQL 16 + Redis 7 integration suite (9 files / 29 tests)
pnpm exec playwright test # Live Chrome E2E suite (requires API + Web running)
pnpm build               # Full monorepo production build (8/8 packages, 42/42 web routes)
pnpm typecheck           # Strict TypeScript checks (14/14 tasks)
```

**Default Local Dev Bootstrap Credentials (seeded by `db:seed` — override in production):**
- Developer Control Center (`/platform/login`): `platform-admin@medrishi.local` / `MedRishi@Platform2026!`
- Pharmacy Admin (`/app/login`): `owner@arogyaseva.local` / `MedRishi@Pharmacy2026!`

---

## Cloud Deployment Overview (Vercel + Supabase + API/Redis)

MedRishi is a monorepo containing both a Next.js frontend (`apps/web`) and a NestJS backend (`apps/api`):

1. **Database — Supabase (PostgreSQL 16 + `pgvector`):**
   - Enable `pgvector` and `pgcrypto` extensions in Supabase.
   - Run `pnpm --filter @medrishi/db db:migrate:deploy` and `pnpm --filter @medrishi/db db:apply-rls` using the **owner/direct** connection (`DATABASE_OWNER_URL`).
   - Point the API runtime (`DATABASE_URL`) at the non-`BYPASSRLS` role (`medrishi_app`) so tenant RLS isolation stays enforced.
2. **Frontend — Vercel (`apps/web`):**
   - Import this GitHub repo in Vercel with **Root Directory:** `apps/web` (or monorepo build command `pnpm --filter @medrishi/web build`).
   - Configure environment variables:
     - `NEXT_PUBLIC_API_BASE_URL=https://<your-api-domain>/api/v1`
     - `NEXT_PUBLIC_SITE_URL=https://<your-web-domain>`
3. **Backend API (`apps/api`) & Redis 7:**
   - Deploy `apps/api` using [infrastructure/docker/Dockerfile.api](infrastructure/docker/Dockerfile.api) on a Docker/Node host (e.g., Railway, Render, Fly.io, AWS ECS in `ap-south-1`).
   - Provision **Redis 7** (e.g., Upstash Redis with TLS or managed Redis) for session revocation and rate limiting.
   - Set distinct production secrets from `.env.example` (never reuse dev secrets) and set `CORS_ALLOWED_ORIGINS=https://<your-web-domain>`.
   - Verify `https://<your-api-domain>/api/v1/health/ready` returns `200` (`postgres: up`, `redis: up`).

See [docs/PILOT_DEPLOYMENT_RUNBOOK.md](docs/PILOT_DEPLOYMENT_RUNBOOK.md) for the complete pre-pilot checklist.

---

## Verified Baseline (`v1.0.0-rc.1`)

| Verification | Result |
| :--- | :--- |
| Monorepo Build (`pnpm build`) | **8/8 packages passed** (`apps/web`: **42/42 routes**) |
| Typecheck (`pnpm typecheck`) | **14/14 tasks passed** |
| Unit Tests (`pnpm test`) | **15/15 passed** (Vitest `4.1.12`, Zod `4.6.7`) |
| Integration Tests (`pnpm test:integration`) | **9/9 files, 29/29 passed** live against PostgreSQL 16 + Redis 7 |
| Browser E2E (`playwright`) | **5/5 passed** in Google Chrome |
| Python Migration Worker (`pytest`) | **3/3 passed** in isolated `.venv` |
| Encrypted Backup & DR Drill | **PASSED** — AES-256-GCM + wrong-key/tamper rejection + `57` tables restored |
| PostgreSQL 16 WAL/PITR Drill | **PASSED** — isolated recovery-to-target-time verified |
| Dependency Audit (`pnpm audit`) | **0 critical, 0 runtime high** (7 dev/CLI-only advisories documented) |

---

## Documentation Map

### Release & Milestone Reports
- [MEDRISHI_RELEASE_READINESS_REPORT.md](MEDRISHI_RELEASE_READINESS_REPORT.md) — Frozen `v1.0.0-rc.1` scope & pilot gates
- [ENGINEERING_AUDIT_REPORT.md](ENGINEERING_AUDIT_REPORT.md) — Independent baseline audit
- [PHASE_9_5_FINAL_REPORT.md](PHASE_9_5_FINAL_REPORT.md) — Security remediation, encrypted backups & OCR/CI hardening
- [PHASE_9_6_FINAL_REPORT.md](PHASE_9_6_FINAL_REPORT.md) — Playwright E2E, isolated WAL/PITR & regulatory package
- [PHASE_10_PROGRESS_REPORT.md](PHASE_10_PROGRESS_REPORT.md) — Live dashboard v2 & P&L / Balance Sheet
- [PHASE_10_WORKFLOW_INTEGRATION_REPORT.md](PHASE_10_WORKFLOW_INTEGRATION_REPORT.md) — Connected PO → GRN → Inventory → POS → Return → Accounting
- [THREE_PORTAL_IMPLEMENTATION_REPORT.md](THREE_PORTAL_IMPLEMENTATION_REPORT.md) — Three-portal ecosystem matrix
- [LOADING_SKELETON_IMPLEMENTATION_REPORT.md](LOADING_SKELETON_IMPLEMENTATION_REPORT.md) — 16 reusable skeleton components & 7 `loading.tsx` boundaries
- [LEGAL_DOCUMENTATION_IMPLEMENTATION_REPORT.md](LEGAL_DOCUMENTATION_IMPLEMENTATION_REPORT.md) — Draft policies & placeholders
- [MULTILEVEL_IP_PROTECTION_IMPLEMENTATION_REPORT.md](MULTILEVEL_IP_PROTECTION_IMPLEMENTATION_REPORT.md) — Branding & watermark system
- [SEO_AND_AI_SEARCH_IMPLEMENTATION_REPORT.md](SEO_AND_AI_SEARCH_IMPLEMENTATION_REPORT.md) — Technical SEO, JSON-LD & `llms.txt`
- [MODERN_FRONTEND_UX_IMPLEMENTATION_REPORT.md](MODERN_FRONTEND_UX_IMPLEMENTATION_REPORT.md) — `Ctrl+K` command palette & mobile drawer

### Governance & Operations
- [PROJECT_STATUS.md](PROJECT_STATUS.md) · [ROADMAP.md](ROADMAP.md) · [DECISIONS.md](DECISIONS.md) · [CHANGELOG.md](CHANGELOG.md)
- [COPYRIGHT.md](COPYRIGHT.md) · [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
- [docs/PILOT_DEPLOYMENT_RUNBOOK.md](docs/PILOT_DEPLOYMENT_RUNBOOK.md) · [docs/DISASTER_RECOVERY.md](docs/DISASTER_RECOVERY.md) · [docs/REGULATORY_REVIEW_PACKAGE.md](docs/REGULATORY_REVIEW_PACKAGE.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) · [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) · [docs/SECURITY.md](docs/SECURITY.md) · [docs/COMPLIANCE.md](docs/COMPLIANCE.md)
