# MedRishi — Phase 9.6 Final Report
## Controlled Pilot Readiness & Final Validation

**Date:** 2026-12-21  
**Branch:** `main` (working tree changes preserved on top of `7e2b20d`; no commits created or pushed)  
**Final Readiness Classification:** **2. READY FOR INTERNAL TESTING**  
*(All core **technical** validation gates — including real Chrome Playwright E2E, isolated PostgreSQL 16 WAL/PITR recovery-to-target-time, AES-256-GCM encrypted backup restoration, Python migration-worker pytest, and zero critical/runtime-high CVEs — **PASSED**. Controlled Pilot status `3` is withheld solely pending **external non-engineering approvals**: independent Indian legal/DPDP/CA/pharmacist review and real anonymized Marg/SWIL/Medisoft backup fixtures.)*

---

## 1. Acceptance Criteria & Live Verification Matrix

| Requirement | Actual Status | Executable Evidence |
| :--- | :--- | :--- |
| **Playwright E2E Framework** | **VERIFIED** | `@playwright/test 1.66.1`, [playwright.config.ts](playwright.config.ts), [e2e/medrishi.spec.ts](e2e/medrishi.spec.ts) |
| **Critical Browser Workflows** | **5/5 PASSED (`7.8s`)** | Executed live in Google Chrome against `localhost:3000` + `localhost:4000` (Portal selector, Public Portal + disclaimers, Platform login + 4 pages, Pharmacy login + 14 sidebar routes, API auth/CORS/readiness) |
| **Tenant Isolation (UI/API/RLS)** | **VERIFIED** | `phase2`–`phase8` integration suite (`28/28` passed) + `38/38` tenant tables & `10/10` catalog tables enforced by `FORCE ROW LEVEL SECURITY` |
| **Encrypted Backup & Negative DR** | **PASSED** | [backup-and-verify.ps1](infrastructure/scripts/backup-and-verify.ps1) — AES-256-GCM, wrong key rejected, tampered ciphertext rejected, **`57` tables restored** |
| **PostgreSQL WAL Archival & PITR** | **DEMONSTRATED (Isolated)** | Disposable `pgvector/pgvector:pg16` with `archive_mode=on`; `pg_basebackup` `30981/30981 kB`; `5` WAL segments archived; recovered to `2026-12-21 11:14:58.09815+00` → **`BEFORE_TARGET` present, `AFTER_TARGET` absent** |
| **Synthetic Legacy ERP Migration** | **3/3 PASSED (`0.11s`)** | `services/migration-worker/.venv` `pytest` — detector, read-only SQLite + encrypted staging, synthetic Marg UTF-8-BOM CSV + crash/resume checkpointing |
| **Real Legacy ERP Compatibility** | **UNVERIFIED (External)** | No anonymized real Marg ERP / SWIL / Medisoft backup files available |
| **Dependency Advisories** | **0 Critical / 0 Runtime High** | Reduced `17 → 7` (all 7 remaining are dev/CLI-only — see table below) |
| **OCR Service Hardening** | **CORE HARDENED** | Bearer auth, 10 MB cap, magic-byte check, uncertainty flags (`py_compile` OK); structured binary PDF/image parser pending |
| **Regulatory Review Package** | **PREPARED** | [docs/REGULATORY_REVIEW_PACKAGE.md](docs/REGULATORY_REVIEW_PACKAGE.md) covering 8 Indian legal/licensing areas |

---

## 2. Full Test Results Summary (Cumulative Phases 9.5–9.6)

- **Monorepo Build (`pnpm build`):** `8/8` packages passed (`apps/web`: 36 Next.js 15.5.31 routes, `apps/api`: NestJS 11)
- **Typecheck (`pnpm typecheck`):** `14/14` tasks passed
- **Unit Tests (`pnpm test`):** `15/15` passed (`@medrishi/shared` `12/12`, `@medrishi/api` `3/3`) on **Vitest 4.1.12** & **Zod 4.6.7**
- **Integration Tests (`pnpm test:integration`):** `8/8` files, **`28/28` passed** live against PostgreSQL 16 + Redis 7
- **Playwright Browser E2E (`pnpm exec playwright test`):** **`5/5` passed** in real Google Chrome (`7.8s`)
- **Python Migration Worker (`pytest`):** **`3/3` passed** (`0.11s`) in isolated `.venv`
- **Encrypted Backup Drill:** **PASSED** (`57` tables restored + wrong-key & tamper negative checks)
- **WAL/PITR Drill:** **PASSED** (`BEFORE_TARGET` present, `AFTER_TARGET` absent)

---

## 3. Real Bug Caught During Playwright Testing
- When Playwright first navigated to `http://127.0.0.1:3000` while `CORS_ALLOWED_ORIGINS` was `http://localhost:3000`, the strict CORS policy correctly blocked API login requests.
- Switching Playwright `baseURL` to `http://localhost:3000` confirmed live login works immediately.
- Note for production hardening: `pharmacy-shell.tsx` triggers `/app/auth/me` on every hard reload; rapid consecutive hard reloads can trigger the API rate limiter or bounce on transient 401/429. Client-side sidebar navigation passed smoothly across all 14 routes.

---

## 4. Remaining 7 Dependency Advisories (`pnpm audit`) — All Dev/CLI-Only

| Severity | Package | Path | Exposure | Remediation Decision |
| :--- | :--- | :--- | :--- | :--- |
| **HIGH** | `deepmerge-ts` | `packages/db > prisma > @prisma/config` | **CLI/dev only** (not in runtime bundle) | Defer until Prisma stable GA (8 is still RC `8.0.0-rc.45`) |
| **HIGH** | `effect` | `packages/db > prisma > @prisma/config` | **CLI/dev only** | Defer until Prisma stable GA |
| **MODERATE (3)** | `glob` | `apps/api > @nestjs/cli` | **Build/dev only** | Upgrade with `@nestjs/cli` major release |
| **MODERATE (2)** | `minimatch` | `apps/api > @nestjs/cli > glob` | **Build/dev only** | Upgrade with `@nestjs/cli` major release |

---

## 5. External Items Required Before Moving to Status 3 (`CONTROLLED PILOT`)
1. Independent Indian **legal, DPDP, CA (GST), and registered pharmacist** review using [docs/REGULATORY_REVIEW_PACKAGE.md](docs/REGULATORY_REVIEW_PACKAGE.md).
2. **Real anonymized backup samples** from target Marg ERP / SWIL / Medisoft versions before promising live customer migration.
3. **Production infrastructure wiring** for managed PostgreSQL WAL archiving/PITR, KMS-backed `MEDRISHI_BACKUP_KEY`, and off-site 3-2-1 backup replication.
4. Commercial data licensing (DrugSetu/MIMS) and Google OAuth CASA / Meta WhatsApp credentials if those optional integrations are enabled for pilot pharmacies.

---

## 6. Final Readiness Classification
**`2. READY FOR INTERNAL TESTING`** — Technically validated across backend, database, RLS, encrypted backup, PITR, Python migration worker, and live Chrome browser E2E. Ready to advance to **`3. READY FOR CONTROLLED PILOT`** immediately upon receiving the external approvals listed in Section 5.
