# Integration Documentation (INTEGRATION_DOCUMENTATION.md)

## 1. Gmail & Purchase Invoice Email Ingestion

### 1.1 Google Restricted Scope & CASA Compliance Reality
Accessing Gmail messages/attachments via `https://www.googleapis.com/auth/gmail.readonly` classifies MedRishi under **Google Restricted Scopes**. Because invoices are fetched and processed on backend servers, Google requires:
1. OAuth App Verification + Domain Ownership Verification.
2. Annual **CASA (Cloud Application Security Assessment)** via an App Defense Alliance (ADA) authorized lab:
   - **AL1 (Tier 2):** SAQ + authenticated DAST scan (~$499–$3,000/yr).
   - **AL2 (Tier 3):** Manual penetration test (~$3,000–$9,000+/yr + ~$500 TrustCB handling fee).
   - Typical timeline: 2–4 weeks.

### 1.2 Dual-Channel Architecture
- **Channel A — Dedicated Invoice-Forwarding Email (Phase 5A, Zero-CASA Day-1):**
  - Each branch receives an isolated inbound address: `invoices+<branch-hmac>@ingest.medrishi.in`.
  - Pharmacies set a 30-second Gmail/Outlook filter forwarding distributor invoices (`has:attachment invoice`) to this address.
  - Inbound MTA (AWS SES / Postmark) → Webhook (HMAC-verified) → MinIO quarantine → OCR Pipeline.
- **Channel B — Official Gmail OAuth (`gmail.readonly`, Phase 5B, CASA-Hardened):**
  - Requests **only** `gmail.readonly` (never `mail.google.com` or `gmail.modify`).
  - Users specify allowed distributor sender domains / labels so non-invoice emails are never fetched or stored.
  - OAuth refresh tokens encrypted with Envelope AES-256-GCM + KMS.
  - Provides 1-click **Disconnect, OAuth Token Revocation (`oauth2.googleapis.com/revoke`), and Data Purge**.
- **Strict Workflow Guardrail:** Neither channel ever posts directly into stock or accounting. All parsed bills land in **Pending GRN Drafts** for human verification.

---

## 2. Document Intelligence & OCR Pipeline
- **Supported Inputs:** PDF (digital & scanned), JPEG, PNG, Excel (`.xlsx`/`.xls`), CSV.
- **Engine:** Python FastAPI sidecar running **PaddleOCR** + `pdfplumber` (digital PDFs) + `openpyxl` (spreadsheets) + LLM-assisted structured JSON normalization (provider-independent).
- **Extracted Fields:** Supplier Name/GSTIN, Invoice No., Date, Line Items (Medicine Name, Batch, Expiry, Qty, Free Qty, Purchase Rate, MRP, Discount, HSN, GST%).
- **Safety:** Low-confidence fields (<0.85) highlighted in amber; unmatched medicines routed to Global Catalog match/verification modal; math checksum (`Qty × Rate - Disc + GST == Line Total`) validated automatically.

---

## 3. WhatsApp Business Cloud API Integration
- **Use Cases:** Transactional PDF invoices, order-ready alerts, DPDP-consented refill reminders.
- **Compliance (DPDP Act 2023/Rules 2025 + TRAI DLT):**
  - Separate consent flags: `dpdp_transactional_consent` vs `dpdp_marketing_consent`.
  - Instant `STOP` / `UNSUBSCRIBE` webhook handler immediately sets opt-out flags and halts future sends.
  - Pre-approved Meta utility/marketing templates; never expose sensitive Schedule X/diagnosis details in plaintext message previews.

---

## 4. POS Hardware & Indian Tax Integrations
- **Thermal Printers (58mm / 80mm):**
  - Tauri Desktop POS Bridge: Direct USB/Serial/Network TCP-9100 **ESC/POS** raw printing + RJ11 cash drawer pulse (`ESC p`).
  - PWA Fallback: WebUSB / WebSerial or crisp CSS `@media print` 80mm thermal layout + A4/A5 PDF via `@react-pdf` / Playwright/Puppeteer.
- **Barcode Scanners:** USB HID keyboard-wedge mode (focus-independent global barcode listener in POS) + camera fallback (ZXing/html5-qrcode) for GS1/EAN-13/EAN-8.
- **GST E-Invoicing (IRP):** Adapter for NIC-authorized GSP (GST Suvidha Provider) APIs to generate IRN + Signed QR Code for B2B invoices (AATO > ₹5 Cr) with automatic 30-day reporting cutoff warning (AATO >= ₹10 Cr).

---

## 5. Graceful Failure Guarantees
Every external integration is wrapped behind circuit breakers and asynchronous BullMQ queues. Failure of Gmail, WhatsApp, DrugSetu, GSP e-Invoice, or LLM APIs **never blocks** retail POS checkout or inventory commits (e.g., failed IRN queues for retry with clear UI badge).
