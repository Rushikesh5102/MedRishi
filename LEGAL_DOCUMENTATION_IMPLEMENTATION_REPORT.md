# MedRishi — Legal Documentation Implementation Report

**Date:** 2026-12-21  
**Status:** **DRAFT PAGES LIVE — PENDING OPERATING ENTITY DETAILS & INDIAN LEGAL COUNSEL SIGN-OFF**

---

## 1. Routes Implemented (Unauthenticated Public Access)
- **`/privacy-policy`** ([page.tsx](apps/web/src/app/privacy-policy/page.tsx)) — 11 sections with table of contents, light/dark & print-friendly styling, accurate verified security controls, AI/OCR processing disclosure, DPDP rights, and explicit placeholders.
- **`/terms-and-conditions`** ([page.tsx](apps/web/src/app/terms-and-conditions/page.tsx)) — Covers acceptance, pharmacy responsibilities, medical/AI/OCR disclaimers, acceptable use, IP & data ownership, subscriptions/termination, India governing-law placeholder.
- **`/public/legal`** ([page.tsx](apps/web/src/app/public/legal/page.tsx)) — Updated with direct links to both full policy pages.

## 2. Configuration Placeholders Required Before Commercial Publication
| Placeholder | Purpose |
| :--- | :--- |
| `[LEGAL_ENTITY_NAME]` | Registered Indian legal entity name |
| `[REGISTERED_ADDRESS]` | Official registered office address |
| `[EFFECTIVE_DATE]` | Approved publication effective date |
| `[PRIVACY_EMAIL]` | Privacy & data-rights contact |
| `[GRIEVANCE_OFFICER_NAME]` / `[GRIEVANCE_OFFICER_EMAIL]` | DPDP / IT Rules Grievance Officer |
| `[LEGAL_EMAIL]` / `[SUPPORT_EMAIL]` | Legal & customer support contacts |
| `[COMMERCIAL_TERMS_REFERENCE]` | Final subscription, billing & refund terms |
| `[JURISDICTION_CITY_STATE]` | Competent court jurisdiction in India |

## 3. Existing Consent & Audit Controls Reused
- Customer-level DPDP flags (`dpdpTransactionalConsent`, `dpdpMarketingConsent`, `consentTimestamp`) and instant WhatsApp `STOP` opt-out webhook (`IntegrationsService`).
- Immutable append-only `audit.audit_events` preserving consent block/opt-out events (rollback defect fixed in Phase 9.5).

## 4. Honestly Deferred / Post-Launch Scope
- **DB-backed policy versioning & acceptance tracking table** (with Developer Portal draft/publish UI) — deferred post-RC to avoid unnecessary schema migration during v1.0.0-rc.1 freeze.
- **Authenticated privacy request ticketing workflow** (access/correction/erasure SLA tracker).
- **Formal Indian legal counsel sign-off** on DPDP Act 2023 / Rules, IT Act, Drugs Rules 1945, Pharmacy Practice Regs 2015, NDPS, GST, and Consumer Protection provisions.
