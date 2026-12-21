# MedRishi — Release Candidate Readiness Report (`v1.0.0-rc.1`)

**Date:** 2026-12-21  
**Scope Status:** **FIRST-RELEASE CORE SCOPE FROZEN**  
**Verdict:** **READY FOR CONTROLLED SINGLE-PHARMACY PILOT PREPARATION** *(pending external Indian legal/DPDP/CA/pharmacist review and live cloud/backup infrastructure provisioning)*

---

## 1. Final Core Gaps Completed in This Release Candidate

| Gap | Status | Implementation |
| :--- | :--- | :--- |
| **A. Purchase Returns (Supplier Debit Note)** | **COMPLETE & TESTED** | `POST /app/purchases/returns` in `PurchasesCustomersController` / `PurchasesCustomersService` (`createPurchaseReturnSchema`). Validates GRN/batch ownership with `FOR UPDATE`, deducts batch qty, appends immutable `PURCHASE_RETURN` `stock_movements`, reduces `supplier.outstandingBalance`, posts balanced double-entry journal (`2000 AP Dr = 1200 Inventory Cr + 1300 Input GST Cr`), and records audit event. |
| **B. Physical Stock Counting** | **COMPLETE** | Added **Stock Count** tab on `/app/inventory` comparing live System Qty vs Physical Qty, showing real-time variance badges, explanation notes, and posting approved deltas strictly through immutable `ADJUSTMENT_AUDIT` ledger movements (`POST /app/inventory/adjustments`). |
| **C. Sales Return Disposition & Quarantine** | **COMPLETE & TESTED** | Extended `createSalesReturnSchema` and `PosService.createSalesReturn()` with `disposition`: `RESTOCKABLE \| QUARANTINED \| DAMAGED \| EXPIRED \| NON_RESTOCKABLE`. Non-restockable returns do **not** increment sellable inventory; `QUARANTINED` flags `isQuarantined: true` and excludes the batch from FEFO POS allocation. Only restockable units debit Inventory (`1200`). |
| **D. PO → GRN Conversion UI** | **COMPLETE** | `/app/purchases` includes **Purchase Orders** tab, **New PO** form, and **Receive GRN** conversion button closing `OPEN` POs to `RECEIVED` upon GRN posting. *(Note: Multi-line PO/GRN entry is supported by backend APIs; the form currently submits 1 line item per submission — noted for fast post-pilot UX polish.)* |

---

## 2. Full System Capabilities (Frozen v1.0.0-rc.1 Scope)
- Isolated **Developer Control Center** (`/platform/*`) with separate JWT domain, TOTP MFA, organization provisioning/suspension, curator approval queue, and audit logs.
- **Pharmacy Administration & Operations** (`/app/*`): Multi-branch RBAC (8 roles / 18 permissions), drug licences (Form 20/21/20F/NDPS), medicines, FEFO batches, immutable `stock_movements`, physical stock counts, inter-branch transfers, suppliers, POs, GRNs, **purchase returns (debit notes)**, customers (DPDP consent), keyboard-first **POS with offline IndexedDB sync**, **sales returns with quarantine disposition**, statutory Schedule H1/X/NDPS registers, **GST HSN summaries**, **Trial Balance**, **Journal Entries**, **P&L & Balance Sheet**, **live operational dashboard**.
- **Global Medicine Intelligence** (`/app/intelligence`, `/platform/catalog`) with 4-category search and SHA-256 composition normalization.
- **Document Intelligence & Prescriptions** (`/app/documents`, `/app/prescriptions`, `services/ocr-service` hardened with auth, 10 MB cap, magic-byte validation, conservative regex parser, human review).
- **AI Assistant & Smart BI** (`/app/assistant`, `/app/analytics`) with deterministic local fallback.
- **Migration Backend & Python Worker** (`/app/migration`, `services/migration-worker` with `.venv` + `pytest` `3/3`).
- **Public Medicine Portal** (`/public`, `/public/conditions`, `/public/safety-notices`, `robots.txt`, `sitemap.xml`).

---

## 3. External Requirements Before Live Customer Pilot
1. Independent Indian **legal, DPDP Act 2023, CA (GST), and registered pharmacist** review using [docs/REGULATORY_REVIEW_PACKAGE.md](docs/REGULATORY_REVIEW_PACKAGE.md).
2. Managed production cloud PostgreSQL with **WAL archiving / PITR**, KMS-backed `MEDRISHI_BACKUP_KEY`, and off-site 3-2-1 backup replication ([docs/DISASTER_RECOVERY.md](docs/DISASTER_RECOVERY.md)).
3. Commercial medicine data licensing (DrugSetu/MIMS), Google OAuth CASA (Gmail Stage 2), Meta WhatsApp credentials, and real anonymized legacy ERP backups if those optional integrations are enabled.

## 4. Deferred Post-Launch Backlog (Out of v1.0 Scope)
- Native Tauri Windows desktop installer & USB ESC/POS thermal printer bridge (`apps/desktop`).
- Multi-line dynamic row editor inside `/app/purchases` PO/GRN modal & standalone Return-to-Supplier modal.
- Dedicated multi-user physical count approval drafts table (currently immediate authorized posting via `ADJUSTMENT_AUDIT`).
- Full PaddleOCR container deployment & template-specific distributor PDF parsers.
- Live GSP / IRP e-Invoice signing.
