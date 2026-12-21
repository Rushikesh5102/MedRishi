# MedRishi — Independent Regulatory & Legal Review Package (India)

**Prepared:** 2026-12-21  
**Disclaimer:** This document maps technical software controls to applicable Indian legal frameworks **for independent professional review**. It is **NOT** legal advice and does **NOT** certify statutory compliance.

| Framework | Implemented Technical Controls | Items Requiring External Professional Sign-Off |
| :--- | :--- | :--- |
| **Drugs and Cosmetics Act, 1940 & Drugs Rules, 1945** | Form 20/21/20F/NDPS branch licence gating, batch/expiry tracking, MRP ceiling checks, prescription capture & verification workflow, immutable `statutory_register_entries` | Legal opinion on electronic prescription validity, state-specific licensing authority retention formats, and Schedule H/H1/X register inspection acceptance |
| **Pharmacy Act, 1948 & Pharmacy Practice Regulations, 2015** | Registered pharmacist verification workflow on prescriptions; explicit Reg. 4.3 non-substitution notice in Medicine Intelligence | State Pharmacy Council rules on digital pharmacist sign-off, tele-pharmacy boundaries, and substitution disclosures |
| **NDPS Act, 1985** | Active `NDPS` licence check + patient/prescriber metadata gating + append-only register | Independent counsel review of electronic NDPS record-keeping & statutory return formats |
| **GST Act & Rules** | CGST/SGST/IGST inclusive line calculation, HSN summaries, GSTR-1/3B summary, double-entry immutable journals, credit notes | Chartered Accountant audit of rounding rules, free-qty ITC treatment, reverse-charge scenarios, and live GSP/IRP e-Invoice signing |
| **DPDP Act, 2023 & Rules** | Purpose-specific transactional vs marketing consent flags, instant `STOP` opt-out webhook, encrypted phone fields, immutable audit trail (fixed rollback bug in Phase 9.5) | Legal review of privacy notice language, Data Fiduciary/Processor roles, Grievance Officer designation, breach notification SLAs, and deletion vs statutory pharmacy retention conflicts |
| **Medical Devices Rules, 2017 (SaMD boundary)** | Strict non-prescriptive disclaimers across AI Assistant, Disease Reference, and Public Portal; human-in-the-loop approvals; no autonomous diagnosis/prescribing | Regulatory specialist confirmation that AI Assistant, BI forecasts, and prescription allergy/duplicate warnings do **not** trigger CDSCO SaMD registration |
| **Commercial Medicine Data Licensing** | Honest `NOT_CONFIGURED` adapter boundary for DrugSetu / MIMS | Commercial redistribution & Public Portal caching contracts with authorized data providers |
| **Google OAuth CASA (Gmail Phase 5B)** | `gmail.readonly` boundary returns `503` until credentials & approval are provisioned | CASA Tier 2/3 security assessment before enabling restricted Gmail scopes |
