# Universal Pharmacy Data Migration Strategy (DATA_MIGRATION_STRATEGY.md)

## 1. Objective & User Experience
Enable pharmacies migrating from legacy Indian desktop ERPs without manual Excel preparation:
**`INSTALL → DETECT → CONNECT → MIGRATE → VERIFY → START`**

---

## 2. Target Legacy Software & Technical Landscape

| Legacy Software | Primary Database / Storage | Typical Location / Challenges | MedRishi Adapter Strategy |
| :--- | :--- | :--- | :--- |
| **Marg ERP** | `.dbf` (xBase/ISAM), proprietary binary indexes, optional SQL Query Executor | Local `C:\MargERP\` folders; undocumented legacy table abbreviations; custom-drawn UI grids | **Method 1:** Read-only `.dbf` reader (`dbfread`) + SQL Executor export; **Method 2/3:** `pywinauto` + `PaddleOCR` report/screen extraction |
| **SWIL / RetailGraph** | Microsoft SQL Server (`.mdf`, Local/LAN instance) | Standard relational schema; Windows Auth or SQL Auth | **Method 1:** Read-only `pyodbc` SQL Server adapter with schema auto-discovery |
| **Medisoft (India)** | Embedded local DBs (Firebird / SQLite / Access `.mdb`/`.accdb` / custom) | Varies across regional versions | **Method 1:** ODBC/Firebird/SQLite read-only adapters; **Method 2/3:** UIA/OCR fallback |
| **Other Indian ERPs** | MySQL, SQLite, Firebird, Access, CSV/Excel exports | Heterogeneous schemas | Generic DB introspector + Document/Report Extractor |

---

## 3. Windows Desktop Migration Agent Architecture

- **Shell:** Lightweight **Tauri** Windows 10/11 desktop app (~15–20 MB) providing the step-by-step wizard UI.
- **Worker Engine:** Embedded **Python 3.12+ sidecar** bundling:
  - Read-only DB drivers: `dbfread`, `pyodbc`, `fdb`, `pymysql`, `sqlite3`.
  - Desktop RPA: `pywinauto` (`win32` + `uia` backends) for navigating authorized open legacy UIs.
  - Visual Table OCR: `PaddleOCR` / `RapidOCR` (ONNX) + OpenCV grid line detector for non-UIA legacy canvas tables.
  - Document Parser: `openpyxl`, `pdfplumber`, `pypdfium2`.
- **Local Encrypted Staging:** **SQLCipher (AES-256 encrypted SQLite)** storing raw extracted rows, checkpoint cursors, and entity hashes on the user's machine.

---

## 4. Five Extraction Methods (Ordered by Fidelity)
1. **Method 1 — Direct Read-Only Database Extraction:** Connects using read-only intent (`ApplicationIntent=ReadOnly` / file-copy snapshot before reading `.dbf` so live legacy locks are never disturbed). Never bypasses database encryption or unknown passwords — prompts the user for authorized credentials if protected.
2. **Method 2 — Automated Desktop UI Interaction (RPA):** Uses Windows UI Automation (`pywinauto`) to export standard Stock, Party, and Ledger reports from the running legacy app with user permission.
3. **Method 3 — Screen & Grid OCR Extraction:** Captures scrollable report windows, detects table rows/columns, runs PaddleOCR, and cross-checks numeric totals (`Qty × Rate = Amount`).
4. **Method 4 — Document Extraction:** Ingests historical PDF/Excel/CSV stock statements and purchase/sales registers when legacy software cannot run.
5. **Method 5 — Vendor-Assisted Export:** Generates a clear request checklist & schema template for the pharmacy's legacy vendor to provide an authorized backup/CSV dump.

---

## 5. Data Recovery Classification & Reconciliation

Every migrated domain (`Medicine Master`, `Opening Batch Stock`, `Customers`, `Suppliers`, `Receivables/Payables`, `Sales History`, `Purchase History`, `Statutory Registers`) is explicitly tagged in the Migration Preview:
- **`FULLY_RECOVERED`** — All source fields mapped & reconciled within 0% variance.
- **`PARTIALLY_RECOVERED`** — Core items/balances imported; optional metadata (e.g., composition or HSN) enriched or missing.
- **`RECONSTRUCTED`** — Derived from historical bills/reports rather than raw master tables.
- **`REQUIRES_REVIEW`** — Unmatched medicine names, negative stock anomalies, or expired batches needing pharmacist sign-off.
- **`UNAVAILABLE`** — Source system did not store or allow read-only access (never falsely claimed as migrated).

### Reconciliation Report Checks
- Source vs Staged vs Imported counts: `Medicines`, `Active Batches`, `Total Stock Units`, `Stock Valuation (MRP & Cost)`, `Customers`, `Suppliers`, `Net Receivable Balance`, `Net Payable Balance`.
- **Safety & Rollback:**
  - Zero modification or deletion of legacy files/DBs (legacy software stays operational during parallel trial).
  - Resumable chunked uploads with SHA-256 deduplication and `Idempotency-Key`.
  - **One-Click Rollback:** Migration creates a tagged `migration_job_id` across all inserted tenant records; before go-live transactions begin, a single rollback cleanly reverses the migration batch inside a transaction.
