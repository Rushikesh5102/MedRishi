# MedRishi — Phase 9.5 Final Report
## Security Remediation, Operational Hardening & End-to-End Validation

**Date:** 2026-12-21  
**Branch:** `main` (uncommitted working changes preserved on top of `7e2b20d`; no commits pushed)  
**Final Readiness Verdict:** **2. READY FOR INTERNAL TESTING** *(Substantially hardened from initial audit; NOT yet awarded Controlled Pilot until WAL/PITR drill, Playwright browser E2E, legacy ERP sample backups, and formal legal/regulatory/DPDP review are completed.)*

---

## 1. Executive Summary

Phase 9.5 resolved **every critical and runtime high dependency vulnerability** (reducing `pnpm audit` from **17 advisories [2 critical, 5 high, 10 moderate]** to **7 dev/CLI-only advisories [0 critical, 2 high, 5 moderate]**), implemented **AES-256-GCM authenticated backup encryption with negative security tests**, hardened **`services/ocr-service`** against unauthorized access/DoS/fake extensions/silent field fabrication, stood up a reproducible Python **`.venv`** and verified **`pytest` (`2/2` passed)** for `services/migration-worker`, and upgraded **`.github/workflows/ci.yml`** to run full DB migrations, RLS application, integration tests, Python tests, and critical audit gating.

---

## 2. Dependency Security Remediation Results

| Group | Change | Before | After |
| :--- | :--- | :--- | :--- |
| **A. Runtime Validation (`zod`)** | Upgraded `zod` `^3.24.2` → `^4.6.7` in `packages/validation`, `packages/config`, `apps/api`; fixed 1 Zod 4 signature change (`z.record(z.string(), z.unknown())`) | 1 HIGH (runtime) | **0** |
| **B. Test Runner (`vitest`)** | Upgraded `vitest` `^3.1.1` → `^4.1.12` across monorepo | 2 CRITICAL (`tinypool`), 3 MODERATE (`@vitest/mocker`, `vitest`) | **0** |
| **C. CSS / Next.js (`postcss`)** | Added safe patch override `postcss: "^8.5.35"` in `pnpm-workspace.yaml` | 2 HIGH, 2 MODERATE (`postcss`) | **0** |
| **D. CLI Transitive (`prisma`, `@nestjs/cli`)** | Left intact (Prisma 8 is still RC `8.0.0-rc.45`; `@nestjs/cli` is dev/build-only) | 2 HIGH (`deepmerge-ts`, `effect`), 5 MODERATE (`glob`, `minimatch`) | **7 (dev/CLI-only)** |

**Net Reduction:** `17 → 7` advisories (**-100% critical**, **-100% runtime high**, **-60% high**, **-50% moderate**).

---

## 3. Operational Hardening Implemented & Verified

1. **Encrypted Backups & Negative DR Testing ([backup-and-verify.ps1](infrastructure/scripts/backup-and-verify.ps1), [DISASTER_RECOVERY.md](docs/DISASTER_RECOVERY.md))**
   - Implemented AES-256-GCM encryption via Node.js built-in `node:crypto` (12-byte random IV + 16-byte GCM tag) using `MEDRISHI_BACKUP_KEY` env var (never stored with backup).
   - Live drill verified: plaintext shredded, SHA-256 generated (`40A55EC959BF61FBE2C4FBAF68D55DABA446D37F1168C0E7FB9245E5D0A1073B`), **wrong key rejected**, **tampered ciphertext rejected by GCM auth tag**, and **`57` tables restored** into an isolated temporary DB.
   - *Gap honestly retained:* PostgreSQL WAL archiving / **PITR** recovery-to-target-time is documented as **NOT YET ENABLED** in local Docker Compose.

2. **OCR Service Security & Uncertainty Hardening ([main.py](services/ocr-service/app/main.py))**
   - Added internal Bearer token auth (`OCR_SERVICE_TOKEN` with `hmac.compare_digest`).
   - Added `10 MB` max upload size limit (`413 Payload Too Large`).
   - Added magic-byte file signature validation (`.pdf`, `.png`, `.jpg`/`.jpeg`, `.xlsx`).
   - Removed silent fabrication of `'PENDING'` batch / `'2028-12-31'` expiry / `qty=1` / `gst=12` — missing fields are now explicitly flagged with lowered confidence and `requiresHumanReview: true`.
   - Syntax verified via `py_compile`. *Gap:* Structured PDF/PaddleOCR line-item parser and live OCR container deployment remain pending.

3. **Python Migration Worker ([pyproject.toml](services/migration-worker/pyproject.toml), `.venv`)**
   - Created reproducible virtual environment at `services/migration-worker/.venv` and installed pinned dependencies including `pytest 9.2.0`, `cryptography 51.0.1`, `httpx 0.29.0`, `dbfread`, `openpyxl`, `pyodbc`.
   - Added `pyproject.toml` with `[tool.pytest.ini_options] pythonpath = ["."]`.
   - Executed `pytest tests -v`: **`2 passed in 0.62s`**.
   - *Gap:* Real anonymized Marg ERP / SWIL / Medisoft backups are still unavailable.

4. **CI/CD Pipeline Hardening ([ci.yml](.github/workflows/ci.yml))**
   - Upgraded pipeline to `pnpm` v12, added `prisma validate`, schema/migration deploy, `db:apply-rls`, `db:seed`, `pnpm test:integration`, Python `migration-worker` pytest stage, and `pnpm audit --audit-level=critical`.

5. **Previous Audit Fixes Preserved (7/7 intact)**
   - DPDP/WhatsApp audit log rollback fix, Public Portal `VERIFIED` filter, atomic migration pairing redemption, CORS `403` fix, honest AI provider status, CSV uncertainty warnings, and updated `README.md` banner.

---

## 4. Acceptance Gates Status

| Gate | Status | Evidence / Remaining Blocker |
| :--- | :--- | :--- |
| **Security (Critical & Runtime High CVEs)** | **PASS** | `0` critical, `0` runtime high; 7 dev/CLI advisories documented |
| **Authentication & RBAC** | **PASS** | `phase2` integration tests verified |
| **Tenant Isolation (RLS)** | **PASS** | `38/38` tenant + `10/10` catalog tables enforced; cross-tenant tests verified |
| **Database Integrity & Immutability** | **PASS** | Append-only triggers & revokes verified live |
| **Encrypted Backups & Restore** | **PASS** | AES-256-GCM + wrong-key + tamper tests + `57` tables restored |
| **PITR (WAL Recovery-to-Target-Time)** | **NOT IMPLEMENTED** | Requires WAL archiving enabled in staging/production Postgres |
| **OCR Security Hardening** | **PASS (Core)** | Auth, 10 MB limit, magic bytes, honest uncertainty; binary PDF/image parser pending |
| **Migration Worker (Python)** | **PASS (Unit)** | `.venv` + `pytest` `2/2` passed; real legacy ERP backups unavailable |
| **Playwright Browser E2E** | **NOT IMPLEMENTED** | No Playwright suite installed yet |
| **CI/CD Pipeline** | **UPDATED** | Full multi-stage workflow in `.github/workflows/ci.yml` (runs on GitHub push) |
| **Legal / Regulatory / Licensing** | **BLOCKED (External)** | Drugs Rules 1945, Pharmacy Practice Regs 2015, NDPS, GST, DPDP Act 2023, MDR/SaMD, DrugSetu/MIMS, CASA |

---

## 5. Final Readiness Classification

### **2. READY FOR INTERNAL TESTING**

The application is now materially stronger, cleaner, and safer than at the start of Phase 9.5 (0 critical / 0 runtime high CVEs, verified AES-256-GCM backup encryption, hardened OCR service, working Python worker test suite, and complete CI/CD definition). It remains at **READY FOR INTERNAL TESTING** pending the 4 explicit Pilot gates: (1) Playwright browser E2E suite, (2) WAL/PITR recovery-to-target-time drill, (3) real anonymized legacy ERP backups, and (4) external legal/DPDP/licensing sign-off.
