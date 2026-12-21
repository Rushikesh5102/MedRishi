# MedRishi — Independent Engineering Audit & Production Readiness Report

**Audit Date:** 2026-12-21  
**Repository Branch:** `main` (base commit `7e2b20d`)  
**Auditor Role:** Principal Software Architect, Security, Database, QA & Indian Regulatory Engineering Lead  
**Overall Readiness Verdict:** **2. READY FOR INTERNAL TESTING** *(NOT yet ready for commercial deployment or unsupervised pilot without resolving dependency CVEs, live integration credentials, legacy ERP fixtures, and legal/regulatory sign-off.)*

---

## 1. Executive Summary

MedRishi has a **remarkably clean, well-structured modular monolith** with real PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`), genuinely separated Platform vs Tenant authentication domains, Argon2id password hashing, AES-256-GCM field encryption, immutable append-only ledgers (`audit_events`, `stock_movements`, `statutory_register_entries`, `journal_entries`, `journal_lines`), and **all 28 live PostgreSQL/Redis integration tests passing**.

However, our independent audit disproved several overly broad historical `"COMPLETE"` claims:
- **17 dependency vulnerabilities remain unresolved** (`2 critical`, `5 high`, `10 moderate`), including `zod` (`3.x` runtime high vulnerability) and `next`'s bundled `postcss` (high).
- **`apps/desktop` and `apps/public-portal` are README-only scaffolds** (the public portal actually runs inside `apps/web/src/app/public/*`; no Tauri desktop binary exists, and Rust/Cargo are not installed).
- **Several external integrations are adapter boundaries only** (DrugSetu/MIMS, Gmail OAuth + CASA, Meta WhatsApp Cloud API, Anthropic/Gemini LLM adapters, live PaddleOCR sidecar deployment).
- **Python migration-worker unit tests could not be executed** in this environment (`pytest` is not installed in Python 3.14 or 3.12).
- **CI workflow (`.github/workflows/ci.yml`)** had a `pnpm` version mismatch (`10` vs `12`) and does not run Prisma migrations, RLS scripts, or integration tests.
- **Concrete bugs found & fixed in this audit:**
  1. **P1 (Audit/DPDP):** `IntegrationsService.sendWhatsAppMessage` rolled back its own `whatsAppMessageLog` and `WHATSAPP_BLOCKED_DPDP_CONSENT` audit event because it threw `HttpException` inside `prisma.withTenant()` transaction.
  2. **P1 (Public Portal Safety):** `PublicPortalService.searchMedicines` and `getPackDetail` did not filter `product: { verificationStatus: 'VERIFIED' }`.
  3. **P2 (Concurrency):** `MigrationService.pairAgent` checked `agent_token_hash` in memory before updating unconditionally (race condition allowing concurrent double-redemption).
  4. **P2 (Error Handling / Security):** CORS rejections returned HTTP `500 INTERNAL_SERVER_ERROR` and logged as unhandled errors instead of returning clean `403 Forbidden`.
  5. **P2 (AI Honesty):** `LlmRouterService.getProviderStatus()` reported `externalLlmEnabled: true` for `ANTHROPIC`/`GEMINI` even though only `OPENAI` and `LOCAL_VLLM` adapters are implemented.
  6. **P2 (OCR Uncertainty):** `DocumentIntelligenceService` now emits explicit uncertainty warnings when CSV invoice rows omit batch number or expiry date.
  7. **P2 (CI/Docs):** Updated `.github/workflows/ci.yml` to `pnpm` v12 and fixed stale Phase 2 banner in `README.md`.

---

## 2. Repository & Environment Assessment

- **Branch / Head:** `main` at `7e2b20d` (no git remotes, no tags).
- **Untracked User File:** `docs/CONVERSATION_TRANSCRIPT.md` (preserved untouched).
- **Runtime Toolchain Verified:**
  - Node.js `v24.21.0`, npm `12.2.3`, pnpm `12.21.0`
  - Python `3.14.7` (`python`), `3.12.10` (`python3`) — `pytest` NOT installed
  - Docker `29.10.1`, Docker Compose `v5.8.1`
  - Running containers: `medrishi-postgres` (`pgvector/pgvector:pg16`, healthy, `127.0.0.1:5432`), `medrishi-redis` (`redis:7-alpine`, healthy, `127.0.0.1:6379`)
  - Not installed on host: `psql`, `redis-cli`, `rustc`, `cargo`, `dotnet`
- **Source Hygiene:** Zero `TODO`, `FIXME`, `mock`, `alert(`, or `console.log` markers in `apps/web/src` or `apps/api/src` (only `mockConfig` in `crypto.service.spec.ts`).

---

## 3. Module-by-Module Independent Audit

| Module | Previous Claim | Actual Status | Verification Evidence | Outstanding Work |
| :--- | :--- | :--- | :--- | :--- |
| **A. Developer Control Center** | Complete | **IMPLEMENTED BUT NOT FULLY VERIFIED** | Isolated `platform_users` auth, separate JWT secrets, TOTP MFA endpoints, org provisioning/suspension, curator queue, audit logs; `phase2` + `phase4` tests pass | No UI E2E tests (Playwright); break-glass workflow & subscription billing engine not wired to payment gateway |
| **B. Pharmacy Administration** | Complete | **VERIFIED COMPLETE (Core)** | `tenant_users`, branches, drug licences, 8 roles/18 perms, branch scoping, lockout, Argon2id, RLS; `phase2` tests pass | No automated password reset email flow; MFA enforcement policy is optional per user |
| **C. POS & Billing** | Complete | **VERIFIED COMPLETE (Backend)** | FEFO, MRP cap, GST calc, Schedule H1/X/NDPS & licence gating, `SELECT ... FOR UPDATE` concurrent last-unit protection, idempotency, returns, IndexedDB offline sync; `phase3` tests pass | Native Tauri ESC/POS USB printing not built (`apps/desktop` is README-only); no live browser E2E test for offline sync |
| **D. Inventory & Purchases** | Complete | **VERIFIED COMPLETE (Backend)** | Batches, append-only `stock_movements`, GRN free qty, suppliers, branch transfers; `phase3` tests pass | Stock reconciliation & physical count UI needs end-to-end UX verification |
| **E. Medicine Intelligence** | Complete | **IMPLEMENTED BUT NOT FULLY VERIFIED** | `catalog` schema RLS write-isolation, SHA-256 composition normalizer, 4-category search, curator queue, import; `phase4` tests pass | DrugSetu/MIMS live data sync requires commercial license contracts; no Meilisearch typo-tolerant indexing |
| **F. Accounting & GST** | Complete | **IMPLEMENTED BUT NOT FULLY VERIFIED** | Double-entry append-only `journal_entries`/`journal_lines`, trial balance, HSN/GSTR summary; `phase3` tests pass | Live GSP / IRP e-Invoice signing & CA-audited GST filing export not connected |
| **G. OCR & Document Intelligence** | Complete | **PARTIALLY IMPLEMENTED** | Native CSV parser, SHA-256 dedupe, human-approved GRN posting; `phase5` tests pass; uncertainty warnings added | `services/ocr-service` has no auth or upload size limit; PDF/PaddleOCR returns `items: []` (raw text only, no structured extraction); OCR service not deployed locally |
| **H. Prescription Management** | Complete | **IMPLEMENTED BUT NOT FULLY VERIFIED** | Allergy matching, duplicate active ingredient warning, illegible-field warning, pharmacist verification; `phase5` tests pass | Binary prescription image OCR depends on `ocr-service` structured extraction |
| **I. AI Pharmacy Assistant** | Complete | **IMPLEMENTED BUT NOT FULLY VERIFIED** | `DETERMINISTIC_LOCAL` fallback works with zero external LLM, permission-aware NL queries, `ai_query_logs` RLS; `phase6` tests pass | `ANTHROPIC` and `GEMINI` adapters are not implemented (status fixed to report honestly); `OPENAI`/`LOCAL_VLLM` untested with live keys |
| **J. Smart Business Intelligence** | Complete | **IMPLEMENTED BUT NOT FULLY VERIFIED** | Moving-average demand forecast with 95% CI, 60-day dead stock, profitability, branch comparison; `phase6` tests pass | Independent validation with large real multi-month pharmacy datasets pending |
| **K. Windows Migration Agent** | Complete | **PARTIALLY IMPLEMENTED** | Backend pairing, chunked staging, reconciliation, commit, rollback verified (`phase7` tests pass); atomic pairing race fixed | `apps/desktop` has no Tauri app; `pytest` unavailable to run `services/migration-worker` tests; no real anonymized Marg/SWIL/Medisoft backups tested |
| **L. Public Medicine Portal** | Complete | **VERIFIED COMPLETE (Core)** | Unauthenticated `/api/v1/public/*` & `/public/*` routes in `apps/web`, `robots.txt`, `sitemap.xml`, `phase8` tests pass; now strictly filters `verificationStatus: 'VERIFIED'` | Commercial drug-data redistribution license required before publishing third-party catalogue data; `apps/public-portal` is README-only |

---

## 4. Automated Test & Verification Results

| Check | Result | Notes |
| :--- | :--- | :--- |
| **Monorepo Build (`pnpm build`)** | **8/8 packages passed** | Next.js 15.5.31 (`36` routes) + NestJS 11 + shared packages |
| **Typecheck (`pnpm typecheck`)** | **14/14 tasks passed** | Zero TypeScript errors |
| **Unit Tests (`pnpm test`)** | **9/9 passed** | `@medrishi/shared` (6/6), `@medrishi/api` `CryptoService` (3/3) |
| **Integration Tests (`pnpm test:integration`)** | **8/8 files, 28/28 passed** | Executed live against PostgreSQL 16 + Redis 7 (re-run verified after fixes) |
| **Backup & Restore Drill** | **PASSED (`57` tables)** | `pg_dump -Fc`, SHA-256 checksum, `pg_restore --list`, isolated temp DB restore verified |
| **Python Worker Tests (`pytest`)** | **BLOCKED** | `pytest` is not installed in Python 3.14 or 3.12 |
| **Browser E2E Tests (Playwright)** | **NOT IMPLEMENTED** | No Playwright/Cypress E2E suite exists yet |

---

## 5. Security & Dependency Audit

### A. Dependency Vulnerabilities (`pnpm audit`) — **17 Unresolved**
| Severity | Package | Vulnerable Path | Patched | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **CRITICAL (2)** | `tinypool` | `vitest` (`^3.1.1`) | `>=2.1.2` | Dev-only test runner dependency; upgrade `vitest` 3→4 carefully |
| **HIGH (1)** | `zod` | `packages/validation` (`^3.24.2`) | `>=4.6.6` | **Runtime input validation dependency** — plan controlled `zod` 3→4 migration |
| **HIGH (2)** | `postcss` | `apps/web > next` (`15.5.31`) | `>=8.5.18` | Build-time CSS / Next.js bundled dep — upgrade `next` / override safely |
| **HIGH (2)** | `deepmerge-ts`, `effect` | `@prisma/client > prisma` (`^6.5.0`) | `>=8.0.0`, `>=3.22.1` | Prisma CLI config transitive deps |
| **MODERATE (10)** | `@vitest/mocker` (2), `vitest` (1), `glob` (3), `minimatch` (2), `postcss` (2) | dev/build deps | Various | Mostly devDependencies (`vitest`, `@nestjs/cli`) |

### B. Application Security Highlights
- **Tenant Isolation (Strong):** All `38` tenant tables and `10` catalog tables in `schema.prisma` are covered by `ENABLE` + `FORCE ROW LEVEL SECURITY` in `rls_and_security.sql`. Runtime uses non-`BYPASSRLS` role `medrishi_app` and transaction-local `set_config(..., true)`.
- **Authentication (Strong):** Separate JWT access/refresh secrets, audiences, issuers, Argon2id (64 MiB, t=3, p=1), refresh token rotation with family reuse detection, Redis revocation checks, account lockout.
- **Immutability (Strong):** `audit.audit_events`, `tenant.stock_movements`, `tenant.statutory_register_entries`, `tenant.journal_entries`, and `tenant.journal_lines` have `UPDATE`/`DELETE`/`TRUNCATE` revoked and PostgreSQL `BEFORE UPDATE OR DELETE` triggers.
- **Backups (Gap):** `backup-and-verify.ps1` creates **unencrypted** `.dump` files. Encrypt backups at rest (e.g. age/GPG/KMS) and configure WAL archiving/PITR before claiming production RPO/RTO.
- **OCR Sidecar (Gap):** `services/ocr-service/app/main.py` lacks API auth and request size limits on `await file.read()`.

---

## 6. Defect Register

| ID | Issue | Severity | Status | Fix / Recommendation |
| :--- | :--- | :--- | :--- | :--- |
| **D-01** | `sendWhatsAppMessage` rolled back DPDP block/failure audit logs inside `$transaction` | **P1** | **FIXED** | Commit log/audit inside `withTenant`, throw `HttpException` outside |
| **D-02** | `PublicPortalService` did not filter `verificationStatus: 'VERIFIED'` | **P1** | **FIXED** | Enforce `verificationStatus: 'VERIFIED'` on search/detail/compare |
| **D-03** | 17 dependency CVEs (`2 critical`, `5 high`, `10 moderate`), incl. runtime `zod` | **P1** | **OPEN** | Schedule controlled upgrades: `zod` 4, `vitest` 4, `next`, `prisma` |
| **D-04** | `MigrationService.pairAgent` non-atomic pairing redemption race | **P2** | **FIXED** | Atomic `updateMany` with `agentTokenHash: null` guard |
| **D-05** | Blocked CORS origins returned HTTP 500 & logged as unhandled errors | **P2** | **FIXED** | Return `ForbiddenException` (HTTP 403) + updated `phase9.hardening.spec.ts` |
| **D-06** | `LlmRouterService` marked unimplemented `ANTHROPIC`/`GEMINI` as enabled | **P2** | **FIXED** | Only mark `OPENAI`/`LOCAL_VLLM` enabled until adapters are implemented |
| **D-07** | `DocumentIntelligenceService` CSV parser masked missing batch/expiry silently | **P2** | **FIXED** | Emit explicit uncertainty warnings for missing batch/expiry |
| **D-08** | `.github/workflows/ci.yml` used `pnpm` v10 (repo uses v12) & skips DB/RLS/integration tests | **P2** | **PARTIAL** | Updated to `pnpm` v12; add DB migration + RLS + integration test step |
| **D-09** | `services/ocr-service` lacks auth, upload size cap, and structured PDF/image line extraction | **P2** | **OPEN** | Add internal bearer token, max file size, and structured parser |
| **D-10** | Backup script writes plaintext `.dump` without encryption or WAL/PITR | **P2** | **OPEN** | Add envelope encryption + off-site 3-2-1 replication + WAL archiving |
| **D-11** | `apps/desktop` & `apps/public-portal` are README scaffolds | **P3** | **OPEN** | Document clearly or build Tauri Windows binary when Rust toolchain is ready |
| **D-12** | `README.md` displayed stale "Phase 2 COMPLETE" status banner | **P3** | **FIXED** | Updated banner to reflect current audited status |

---

## 7. Regulatory & Legal Readiness (Non-Legal-Advice Summary)

Software foundations exist for Schedule H1/X/NDPS registers, Form 20/21/20F/NDPS licence gating, MRP caps, pharmacist Rx verification, and DPDP consent + `STOP` opt-out. However, **software controls do not equal legal compliance**. Prior to commercial launch, obtain formal professional review for:
- Drugs and Cosmetics Act, 1940 & Drugs Rules, 1945 (record retention, electronic prescription validity, Schedule H/H1/X)
- Pharmacy Act, 1948 & Pharmacy Practice Regulations, 2015 (Reg. 4.3 non-substitution)
- NDPS Act, 1985
- GST Act / Rules & e-Invoice / GSP requirements
- Digital Personal Data Protection Act, 2023 & notified Rules (consent notices, grievance officer, breach notification, deletion vs statutory retention)
- Medical Devices Rules, 2017 (confirm non-SaMD boundary for AI/BI/reference features)

---

## 8. Final Recommendation

### **2. READY FOR INTERNAL TESTING**

**Why:** The core backend architecture, multi-tenant RLS isolation, immutable ledgers, auth domain separation, POS concurrency protection, backup restoration (`57` tables), and live integration suite (`28/28`) are genuinely working and verified.

**Why NOT Pilot or Commercial Production yet:**
1. Unresolved runtime high CVE in `zod` (and 16 other audit advisories).
2. No backup encryption at rest or automated WAL/PITR.
3. No Playwright browser E2E suite or real anonymized Marg/SWIL/Medisoft migration backups tested.
4. External commercial licensing (DrugSetu/MIMS), Google OAuth CASA, WhatsApp Meta credentials, and formal Indian legal/regulatory counsel sign-off are still pending.
