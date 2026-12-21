# MedRishi `v1.0.0-rc.1` — Controlled Single-Pharmacy Pilot Runbook

**Status:** Release Candidate Frozen — Ready for Controlled Pilot Preparation  
**Target Scope:** 1 real pharmacy (1–2 branches, 2–5 staff users), supervised daily reconciliation  

> **IMPORTANT:** Do **not** onboard real patient/prescription data until independent Indian legal/DPDP/CA/pharmacist review is complete ([REGULATORY_REVIEW_PACKAGE.md](./REGULATORY_REVIEW_PACKAGE.md)) and managed cloud backups + WAL/PITR are active ([DISASTER_RECOVERY.md](./DISASTER_RECOVERY.md)).

---

## 1. Pre-Pilot Infrastructure Checklist
- [ ] Provision managed **PostgreSQL 16** (with `pgvector`, `pgcrypto`, `archive_mode=on`, WAL archiving to encrypted Indian-region object storage, e.g., `ap-south-1`).
- [ ] Provision **Redis 7** (AOF enabled, TLS + password auth, private VPC only).
- [ ] Generate **distinct production secrets** (minimum 32 chars each, stored in KMS/vault — never in Git):
  - `PLATFORM_JWT_ACCESS_SECRET`
  - `PLATFORM_JWT_REFRESH_SECRET`
  - `TENANT_JWT_ACCESS_SECRET`
  - `TENANT_JWT_REFRESH_SECRET`
  - `FIELD_ENCRYPTION_KEY` (64-char hex / 32 bytes)
  - `MEDRISHI_BACKUP_KEY` (64-char hex / 32 bytes, stored **separately** from backups)
- [ ] Set `NODE_ENV=production` and exact `CORS_ALLOWED_ORIGINS=https://app.<domain>`.
- [ ] Deploy API (`infrastructure/docker/Dockerfile.api`), Web (`infrastructure/docker/Dockerfile.web`), and optionally `services/ocr-service` (with `OCR_SERVICE_TOKEN` set).
- [ ] Run initial database setup:
  ```bash
  pnpm --filter @medrishi/db db:migrate:deploy
  pnpm --filter @medrishi/db db:apply-rls
  ```
- [ ] Verify `/api/v1/health/ready` returns `200` with `postgres: up` and `redis: up`.
- [ ] Schedule nightly encrypted backup + verify restore drill (`infrastructure/scripts/backup-and-verify.ps1 -RunNegativeTests`).

---

## 2. Pilot Pharmacy Onboarding Sequence (Day 0)
1. **Platform Admin (`/platform/login`)**: Provision the pilot pharmacy organization & initial branch; confirm `status: ACTIVE`.
2. **Branch Drug Licences (`/app/branches`)**: Enter valid Form 20 / Form 21 / Form 20F / NDPS licence numbers and expiry dates.
3. **Staff & RBAC (`/app/employees`, `/app/roles`)**: Create distinct accounts for Owner, Registered Pharmacist, Cashier, and Accountant (do **not** share logins). Enable TOTP MFA for Owner & Pharmacist.
4. **Suppliers & Medicines (`/app/suppliers`, `/app/medicines`, `/app/intelligence`)**: Enter distributors and import/link core SKUs with accurate HSN, GST rate, and Schedule class.
5. **Opening Stock (`/app/purchases`)**: Post opening stock via GRN with accurate batch numbers, expiry dates, MRP, and purchase cost.

---

## 3. Daily & Weekly Pilot Operating Routine
- **Daily (End of Day):**
  - Check **Dashboard (`/app/dashboard`)**: reconcile today's bill count, Cash/UPI/Card split, and pending approvals (OCR drafts, Rx awaiting pharmacist, offline sync reconciliation).
  - Check **Accounting (`/app/accounting`) → Trial Balance**: verify `Dr === Cr` (variance `< ₹0.05`).
  - Export daily statutory registers if Schedule H1 / X / NDPS items were dispensed.
- **Weekly:**
  - Run **Physical Stock Count (`/app/inventory` → Stock Count)** on top 20 fast-moving items + all controlled drugs; investigate any variance before posting.
  - Review **Expiring ≤ 60 Days** batches and process supplier **Purchase Returns (`POST /app/purchases/returns`)** where eligible.
  - Confirm **nightly encrypted backup** checksum & restore verification succeeded.

---

## 4. Pilot Feedback Log & Exit Criteria (Before Pharmacy #2)
Track every real counter issue by severity (`P0` data/money/security, `P1` workflow blocker, `P2` UX friction, `P3` cosmetic).

**Pilot passes and unlocks wider rollout when:**
- [ ] 14 consecutive operating days with **zero P0** defects (no cross-tenant/branch leaks, no negative stock, no unbalanced journals).
- [ ] Daily Cash/UPI/Card totals match physical counter reconciliation within ₹1 rounding.
- [ ] Offline POS disconnect → reconnect → sync tested cleanly at least once.
- [ ] Registered pharmacist, cashier, and owner sign off on day-to-day usability.
- [ ] External legal/DPDP/CA/pharmacist review sign-off received.
