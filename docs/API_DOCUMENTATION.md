# API Documentation & Contract Standards (API_DOCUMENTATION.md)

> **Implementation Status (Phase 8):** `/api/v1/health/*`, `/api/v1/platform/*`, `/api/v1/app/*`, `/api/v1/migration-agent/*`, and `/api/v1/public/*` are **implemented and tested**. Remaining Phase 9 work covers production hardening, load/penetration testing, and legal/compliance sign-off.

## 1. API Design Principles
- **Protocol:** RESTful JSON over HTTPS (TLS 1.3), OpenAPI 3.1 auto-generated from NestJS DTOs + Zod validation schemas.
- **Versioning:** URI prefix `/api/v1/{domain}/...` where `{domain}` is strictly partitioned into `platform`, `app`, or `public`.
- **Standard Envelope:**
  ```json
  {
    "data": {},
    "meta": { "requestId": "req_01J...", "timestamp": "2026-12-17T04:00:00Z", "pagination": { "cursor": "...", "limit": 25 } },
    "error": null
  }
  ```
- **Error Envelope:** `{ "data": null, "error": { "code": "SCHEDULE_X_RX_REQUIRED", "message": "...", "details": [...] } }`
- **Idempotency:** All mutating financial, POS sync, GRN post, payment, and migration commit endpoints **require** an `Idempotency-Key: <UUIDv7>` header (stored in PostgreSQL `idempotency_keys` inside the same ACID transaction).

---

## 2. Authentication & Context Headers

| Domain | Auth Mechanism | Required Headers |
| :--- | :--- | :--- |
| **`/api/v1/platform/*`** | Platform JWT (`aud=medrishi-platform`) + TOTP MFA claim | `Authorization: Bearer <token>` |
| **`/api/v1/app/*`** | Tenant JWT (`aud=medrishi-app`) | `Authorization: Bearer <token>`, `X-Branch-Id: <uuid>`, `Idempotency-Key: <uuid>` (on writes) |
| **`/api/v1/public/*`** | Anonymous / API-rate-limited | None (strictly read-only, cacheable via CDN) |
| **`/api/v1/migration-agent/*`** | Short-lived Pairing Token + mTLS/Device Token | `Authorization: Bearer <agent-session-token>` |

---

## 3. Core Endpoint Groups (Contract Summary)

### 3.1 Platform Control Center (`/api/v1/platform/*`)
- `POST /auth/login`, `POST /auth/mfa/verify`
- `GET/POST /organizations`, `PATCH /organizations/:id/status` (activate/suspend)
- `GET/POST /subscriptions`, `GET /analytics/overview`
- `GET /catalog/ingestion-queue`, `POST /catalog/records/:id/approve`, `POST /catalog/records/:id/reject`
- `GET/PATCH /feature-flags`, `POST /announcements`, `GET /health/deep`, `GET /backups/status`, `GET /audit-logs`

### 3.2 Pharmacy Admin & POS (`/api/v1/app/*`)
- **Auth & Org:** `POST /auth/login`, `GET /me/permissions`, `GET/POST /branches`, `GET/POST /branches/:id/licenses`, `GET/POST /employees`, `PATCH /roles/:id/permissions`
- **POS & Billing:**
  - `GET /pos/snapshot?since=<iso>` — Delta sync of medicines, active batches, GST rates, schedule flags for offline POS.
  - `POST /pos/invoices` — Online checkout (atomic FEFO + GST + movement ledger + statutory register).
  - `POST /pos/sync` — Batch idempotent upload of offline outbox transactions; returns per-item ack + reconciliation flags.
  - `POST /pos/returns` — Sales return + credit note + batch restock movement.
- **Inventory & Batches:**
  - `GET /inventory/stock`, `GET /inventory/batches?expiringDays=60`, `POST /inventory/adjustments` (requires `reasonCode` + permission), `POST /inventory/transfers`, `POST /inventory/transfers/:id/receive`
- **Purchases, GRN & Suppliers:**
  - `GET/POST /suppliers`, `GET/POST /purchase-orders`
  - `POST /purchases/grn` (draft or post; updates batches + movement ledger + supplier payable + accounting journal)
- **Medicine Intelligence:**
  - `GET /medicines/intelligence/search?q=...&branchId=...` — Returns strictly partitioned 4 categories (`inInventory`, `globalNotInInventory`, `relatedCompositions`, `therapeuticAlternatives`).
  - `GET /medicines/intelligence/compare?packIds=id1,id2,id3`
- **Prescriptions & Compliance:**
  - `POST /prescriptions/upload` (triggers OCR job), `PATCH /prescriptions/:id/verify` (Registered Pharmacist role required)
  - `GET /compliance/registers?type=H1|X|NDPS&from=...&to=...&format=pdf|csv`
  - `GET /gst/reports/gstr1`, `GET /gst/reports/gstr3b`, `POST /gst/einvoice/:invoiceId/generate`
- **Document OCR, Gmail & WhatsApp:**
  - `POST /documents/ingest` (PDF/image/Excel → BullMQ → PaddleOCR), `GET /documents/jobs/:id`, `POST /documents/jobs/:id/approve-to-grn`
  - `POST /integrations/gmail/oauth/callback`, `POST /integrations/gmail/sync`, `DELETE /integrations/gmail/disconnect`
  - `GET /integrations/email-forwarding/address`
  - `POST /integrations/whatsapp/send-invoice`, `POST /integrations/whatsapp/webhook` (opt-out `STOP` handler)
- **AI Assistant, Smart BI & Disease Reference:**
  - `GET /ai/status`, `GET /ai/history`, `POST /branches/:branchId/ai/query` — Permission-aware read-only RAG + parameterized analytics query; returns answer, citations, confidence score, and structured data.
  - `GET /branches/:branchId/analytics/bi` — Demand forecasting (with 95% CI & assumptions), 60-day dead stock, product profitability, and branch comparison (`reports.view`).
  - `GET /conditions`, `GET /conditions/:slug` — Verified educational disease & medical reference search (strictly non-prescriptive).
- **DPDP Privacy:**
  - `POST /customers/:id/consent`, `GET /customers/:id/data-export`, `POST /customers/:id/erasure-request`

### 3.3 Public Medicine Portal (`/api/v1/public/*`)
- `GET /medicines/search?q=...&type=brand|salt|manufacturer|barcode`
- `GET /medicines/packs/:slug`
- `GET /medicines/compare?ids=...`
- `GET /conditions/:slug` (Educational disease reference + non-prescriptive class info)
- `GET /safety-notices` (Official CDSCO/NPPA recalls & alerts)

### 3.4 Migration Agent API (`/api/v1/migration-agent/*` & `/api/v1/app/branches/:branchId/migrations/*`)
- `POST /app/branches/:branchId/migrations/pairing-token`, `GET /app/branches/:branchId/migrations`, `GET /app/branches/:branchId/migrations/:sessionId/reconciliation`, `POST .../commit`, `POST .../rollback`
- `POST /migration-agent/pair`, `POST /migration-agent/sessions/:id/chunks` (idempotent resumable chunk upload), `POST /migration-agent/sessions/:id/preview`
