# Indian Legal & Regulatory Compliance Assessment (COMPLIANCE.md)

> **Disclaimer:** This document establishes engineering compliance controls mapped to Indian statutes. **Formal legal review by an Indian Pharmaceutical & Data Protection Counsel is mandatory before commercial launch.**

---

## 1. Drugs and Cosmetics Act, 1940 & Drugs Rules, 1945

### 1.1 Branch Licensing Controls
MedRishi models retail and future wholesale licences per branch (`tenant.branch_licenses`):
- **Form 20 (Rule 61(1)):** Retail sale of general allopathic drugs (excluding Sch C, C(1), X).
- **Form 21 (Rule 61(2)):** Retail sale of biological & special products in Schedules C & C(1) (vaccines, insulin, sera, injectables).
- **Form 20F (Rule 61(3)):** Retail sale of Schedule X psychotropic/habit-forming drugs.
- **Form 20B / 21B / 20G:** Wholesale equivalents for distribution expansion.
- **Enforcement Rule:** POS blocks billing of a Schedule X item if the active branch lacks an unexpired `FORM_20F` licence record, and blocks Schedule C/C1 items without `FORM_21`.

### 1.2 Schedule H, H1, X & NDPS Act, 1985 Dispensing & Registers
| Classification | POS Dispensing Guardrail | Statutory Register & Retention |
| :--- | :--- | :--- |
| **Schedule H** | Requires Prescription reference & Registered Pharmacist supervision | Prescription archive; cash memo copies preserved **2–3 years** (aligned to **5 years** under Pharmacy Practice Regs) |
| **Schedule H1** (Rule 65(3)(1)(h)) | Mandatory prescriber name/address, patient name/address, drug, qty; warns on unauthorized repeat | Dedicated **Schedule H1 Register**; immutable retention **>= 3 years** from last entry (stored 5+ years) |
| **Schedule X** (Rule 65) | Requires duplicate prescription (one copy retained/scanned by pharmacy); no auto-refill; Form 20F check | Bound/page-numbered exportable **Schedule X Register** linking purchase batch/supplier to patient/prescriber; retained **>= 5 years** |
| **NDPS Act, 1985** | Special narcotic/psychotropic authorization & licence validation | Daily Opening Balance + Receipts + Dispensing + Closing Balance **NDPS Ledger**; retained **>= 5–10 years** |

---

## 2. Pharmacy Act, 1948 & Pharmacy Practice Regulations, 2015
- **Registered Pharmacist Supervision:** Every branch records its active Registered Pharmacist(s) (State Pharmacy Council Reg. No. & validity).
- **Prohibition of Substitution (Regulation 4.3 & 13(c)):** A pharmacist **shall not substitute** a prescribed medicine without explicit documented consent/approval of the Registered Medical Practitioner (RMP).
  - *Software Implementation:* MedRishi's 4-category search clearly separates exact matches from related/therapeutic alternatives. Changing a brand on a verified prescription requires an explicit *"RMP Consent Obtained (Dr. Name, Date, Channel/Note)"* attestation logged immutably.
- **5-Year Patient Record Retention & 72-Hour Production (Regulation 6.2 & 13(f)):** All patient prescriptions and dispensing records are retained for a minimum of **5 years** and exportable as structured PDF/JSON bundles within minutes (well inside the **72-hour** legal window).

---

## 3. GST Legislation (CGST Rules, 2017 — Rule 46 & E-Invoicing)
- **Mandatory Pharmacy Tax Invoice Fields:** Supplier Name, Address, 15-char GSTIN, Sequential Invoice No. (<= 16 chars), Invoice Date, Place of Supply (State Code), Buyer GSTIN (B2B) or details (B2C > ₹50,000), HSN Code (`3004` / `3003` — **4 digits** if AATO <= ₹5 Cr, **6 digits** if AATO > ₹5 Cr), Batch No., Expiry Date, MRP, Qty, Taxable Value, CGST/SGST or IGST breakup, and Seller/Buyer Drug Licence Numbers.
- **GST Slabs Supported:** `0%` (Nil — human blood, specified life-saving drugs), `5%` (vaccines, insulin, diabetic test strips), `12%` (standard allopathic/ayurvedic/homeopathic formulations under HSN 3004), `18%` (nutraceuticals, protein supplements, medicated cosmetics).
- **E-Invoicing (IRP):** Configurable `gst_aato_tier` per organization. Mandatory B2B IRN + Signed QR generation when AATO > ₹5 Cr, plus automated **30-day IRP reporting alert/cutoff enforcement** for AATO >= ₹10 Cr.

---

## 4. Digital Personal Data Protection (DPDP) Act, 2023 & DPDP Rules, 2025
- **Key Milestones (G.S.R. 846(E), notified Nov 13, 2025):** Consent Manager framework active Nov 13, 2026; **full enforcement May 13, 2027** (penalties up to ₹250 Cr).
- **Architecture Controls:**
  1. **Granular Purpose-Specific Consent:** Separate opt-in flags & timestamps for `Transactional Billing/Rx Care` vs `Refill Reminders` vs `Promotional WhatsApp/SMS`.
  2. **Multilingual Notice Versioning:** Stores `consent_notice_version` and language shown to Data Principal.
  3. **72-Hour Breach Notification Readiness:** Security Incident module in Developer Control Center tracks containment, root-cause, and generates DPB + Data Principal notification templates within SLA.
  4. **Data Principal Rights vs Statutory Retention Reconciliation:** Erasure requests immediately anonymize marketing/non-statutory profile fields while legally retaining statutory Schedule H1/X/GST/5-year Rx records under *legal obligation exemption* until statutory retention expiry, then automatically purging.

---

## 5. Medical Devices Rules, 2017 (CDSCO SaMD Boundary)
- **Boundary Enforcement:** Software performing autonomous diagnosis, patient-specific dosing recommendations, or clinical treatment decisions risks classification as **Class B/C/D Software as a Medical Device (SaMD)** requiring CDSCO licensing & ISO 13485 QMS.
- **MedRishi v1 Scope:** Strictly constrained to **administrative pharmacy operations, factual drug composition lookup, rule-based reference alerts** (sourced directly from licensed clinical databases), and **educational reference** — never autonomous prescribing or diagnostic scoring.
