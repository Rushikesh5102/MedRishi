# Product Requirements Document (PRD.md)

## 1. Product Vision & Market Positioning

MedRishi is a next-generation multi-tenant SaaS operating system for Indian retail pharmacies, multi-branch pharmacy chains, and future wholesale/distribution operations. It combines the operational depth of legacy Indian ERPs (Marg ERP, SWIL RetailGraph, Medisoft India) with modern UX, offline-resilient POS, exact-composition Medicine Intelligence, OCR/Gmail invoice automation, permission-aware AI, zero-spreadsheet legacy migration, and a public SEO medicine portal.

### Non-Negotiable Product Invariants
1. **Offline-Safe Core Operations:** Billing, FEFO batch selection, GST calculation, and cash/UPI/card checkout must continue during internet or AI outages.
2. **Strict Data & Portal Isolation:** Developer Control Center, Pharmacy Administration/POS, and Public Portal have hard security and data boundaries.
3. **Human-in-the-Loop High-Risk Actions:** AI, OCR, Gmail ingestion, and migration workflows never silently mutate stock, accounting ledgers, prescriptions, or global verified drug records.
4. **No Unauthorized Clinical Claims:** Neither the Public Portal nor the AI Assistant prescribes medicines, recommends self-medication, or authorizes prescription substitution.

---

## 2. Target User Personas

| Persona | Experience Used | Key Jobs-to-be-Done |
| :--- | :--- | :--- |
| **Platform Developer / Ops** | Developer Control Center | Provision/suspend organizations, curate global medicines, monitor health/backups/errors, manage feature flags & API keys |
| **Pharmacy Owner** | Pharmacy Admin & POS | Track multi-branch sales, gross profit, expiry risk, supplier payables, staff permissions, GST & statutory compliance |
| **Registered Pharmacist** | Pharmacy Admin & POS | Verify prescriptions, dispense Schedule H/H1/X drugs legally, inspect exact composition equivalents, check allergies/interactions |
| **Cashier / Billing Counter** | POS (Web/Desktop) | Sub-second barcode/keyboard billing, FEFO batch allocation, split payments, thermal/PDF printing, sales returns |
| **Inventory / Purchase Manager** | Pharmacy Admin | Receive GRNs (via OCR/Gmail or manual), manage batch expiry, execute branch transfers, reconcile physical stock |
| **Accountant** | Pharmacy Admin | Reconcile supplier/customer ledgers, GSTR-1/3B exports, e-Invoice IRN tracking, credit notes, P&L |
| **Customer / Public User** | Public Portal | Look up verified brand/salt compositions, compare packs/MRPs, read educational disease/safety notices without login |

---

## 3. Three Distinct Application Experiences

### 3.1 Developer Control Center
- **Authentication:** Dedicated platform IdP, mandatory TOTP/hardware MFA, IP allowlist option, zero implicit access to tenant private records.
- **Capabilities:**
  - Global SaaS dashboard (active tenants, MRR/subscriptions, API/AI usage, queue lag).
  - Organization & pharmacy lifecycle (onboarding, plan limits, activation, suspension, billing).
  - Global Medicine Database governance (ingestion pipeline monitoring, duplicate merge queue, human verification/approval workflow, recall/ban notices).
  - External API, AI model routing, and integration health management.
  - Observability: server, PostgreSQL, Redis/BullMQ, error tracking, backup verification status, DR drill status, security incidents, deployments.
  - Feature flags, maintenance announcements, platform audit logs, notification broadcasting.

### 3.2 Pharmacy Administration & POS Portal (22 Core Modules)
1. **Dashboard:** Configurable widgets — today/monthly sales & estimated gross profit, inventory valuation, low/out-of-stock, near-expiry/expired, supplier/customer outstandings, recent txns, fast/slow movers, purchase summary, branch comparison.
2. **Billing & POS:** Keyboard-first + touch-friendly; barcode scan; brand/composition search; FEFO batch auto-pick + manual override (logged); MRP cap check; line/bill discounts; GST (0/5/12/18% + CGST/SGST/IGST); Cash/UPI/Card/Split payments; sales returns & credit notes; draft bills; crash recovery; ESC/POS thermal + A4/A5 PDF invoices.
3. **Medicine Management:** Tenant medicine catalog linked to Global Medicine IDs + tenant-only unverified custom items (flagged for review).
4. **Inventory Management:** Real-time stock computed from immutable movement ledger, low-stock/dead-stock alerts, physical stock count & reconciliation, damaged/expired quarantine, branch stock visibility.
5. **Batch Management:** Batch number, mfg/expiry dates, purchase rate, MRP, PTR/PTS, rack/shelf location, FEFO sorting, recall freeze flag.
6. **Purchase Management:** Purchase Orders, Purchase Invoices, GRNs, free quantity (`Qty + Free`) cost calculation, batch/expiry capture, purchase returns, OCR-assisted invoice entry.
7. **Supplier Management:** Distributor profiles, GSTIN, Drug License Nos. (20B/21B), payment terms, price comparison, payable ledger, payment history.
8. **Customer Management:** Patient/customer directory, purchase history, linked prescriptions, allergy tags, DPDP granular consent flags (transactional vs promotional), refill reminders, credit balances.
9. **Prescription Management:** Camera/upload OCR, pharmacist verification screen, illegible field highlighting, duplicate ingredient/allergy/DDI warnings, mandatory Schedule H/H1/X linkage.
10. **Accounting:** Double-entry operational ledger (Sales, Purchases, Returns, Cash/Bank/UPI, Payables, Receivables, Expenses, Credit/Debit Notes), Trial Balance & Gross Profit reports.
11. **GST Management:** HSN-wise tax summaries (HSN 3003/3004 etc.), GSTR-1 & GSTR-3B JSON/Excel exports, B2B e-Invoice IRN generation support (>₹5 Cr AATO).
12. **Employee Management:** Staff profiles, branch assignment, Registered Pharmacist registration number & validity, 8 default roles + granular permission overrides.
13. **Branch Management:** Branch drug licences (Form 20/21/20F), branch-scoped stock & registers, inter-branch stock transfers (in-transit tracking), consolidated vs per-branch P&L.
14. **Reports & Analytics:** Statutory registers (Schedule H, H1, X, NDPS), expiry loss, GST tax, dead stock, product/brand profitability, demand forecast (with confidence & assumptions).
15. **AI Pharmacy Assistant:** Permission-aware natural language queries over authorized branch/org inventory, sales, and medicine reference with citations & confidence indicators.
16. **Medicine Intelligence:** Exact composition matching + mandatory 4-category search separation + side-by-side comparison + educational disease reference.
17. **Document Management:** Encrypted S3/MinIO archive of purchase bills, Rx scans, licences, recall notices, and migration reports with retention rules.
18. **Gmail Integration:** OAuth `gmail.readonly` (and Phase 5A dedicated forwarding email) → invoice email filter → attachment OCR → medicine match → Pending GRN draft → Human approval.
19. **WhatsApp Integration:** Consent-gated transactional invoices, refill reminders, order updates via WhatsApp Business Cloud API with instant `STOP` opt-out.
20. **Data Migration Centre:** Downloadable Windows Migration Agent link, pairing token, staging preview, field mapping review, reconciliation report, one-click commit & rollback window.
21. **Settings:** Organization profile, thermal/A4 invoice templates, GST/e-invoice config, offline terminal pairing, DPDP retention & consent notices.
22. **Audit Logs:** Immutable filterable trail of billing edits, stock adjustments, permission changes, Rx verifications, exports, and break-glass actions.

### 3.3 Public Portal (Unauthenticated, SEO-Friendly)
- **Search:** Brand, generic name, salt composition, manufacturer, barcode/GTIN.
- **Display:** Verified composition, strength, dosage form, release type, marketer/manufacturer, pack size, reference MRP / NPPA ceiling price (if scheduled), regulatory schedule badge, official CDSCO/NPPA safety/recall notices, educational disease info, FAQs, side-by-side comparison.
- **Verification Transparency:** Clear badge distinguishing `Verified (Official/Licensed)` vs `Unverified / Pending Review`.
- **Hard Guardrails:** Zero pharmacy stock/availability, zero customer/Rx/financial data, zero diagnosis or self-medication prompts.

---

## 4. Medicine Intelligence Functional Specification

Every pharmacy search query returns results strictly partitioned into four distinct sections:
1. **Available in My Inventory:** Exact composition + strength + dosage form + release characteristic match currently stocked in the active branch (shows Batch, Expiry, Available Qty, MRP, Rack).
2. **Exists in Global Database (Not in Inventory):** Exact composition/formulation match verified in Global Catalog but out of stock / unstocked in the active branch (allows quick PO/order addition).
3. **Related Composition Matches:** Partial salt overlap, different salt form (e.g., Sodium vs Potassium), different strength (e.g., 500mg vs 650mg), or different release type (IR vs SR/XR) — with explicit diff badges explaining every variance.
4. **Therapeutic Alternatives:** Same ATC/pharmacological class with different active molecules — labeled strictly as *"Therapeutic Class Reference Only — Not Identical; Requires Prescriber Authorization for Substitution"*.
