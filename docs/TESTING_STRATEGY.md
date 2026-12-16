# Testing Strategy (TESTING_STRATEGY.md)

## 1. Testing Pyramid & Quality Gates

No module is considered complete until its backend API, frontend UI, RBAC permissions, validation, error handling, and automated tests pass in CI.

| Layer | Tools | Scope & Targets |
| :--- | :--- | :--- |
| **Unit Tests** | Vitest / Jest, Pytest | Pure calculators: FEFO batch selection, GST CGST/SGST/IGST & HSN slabs, free-qty effective cost, composition SHA-256 signature hash, DPDP retention rules |
| **Integration Tests** | NestJS Testing + Testcontainers (PostgreSQL 16 + Redis) | Real DB transactions, `stock_movements` immutability triggers, double-entry journal balance constraints, Idempotency-Key replay |
| **Security & Tenant Isolation Tests** | Supertest + Testcontainers | Cross-tenant read/write attempts across every `/api/app/*` route; unset RLS context fail-closed test; Platform JWT rejected on Tenant routes; Cashier attempting Pharmacist/Admin actions |
| **End-to-End (E2E) Tests** | Playwright | Full POS checkout, Rx verification + Schedule H1/X register generation, GRN approval, 4-category Medicine Intelligence search, Public Portal isolation |
| **Offline & Concurrency Tests** | Playwright Network Throttling + k6 | Offline POS bill creation + disconnect/reconnect sync; simultaneous dual-cashier sale of last unit on same batch |
| **Migration & DR Tests** | Pytest + SQLCipher + Docker Postgres | Interrupted Windows migration resume without duplicates; rollback verification; `pgBackRest` PITR restore verification |

---

## 2. Mandatory Critical Scenarios (Release Blockers)

1. **Offline POS Continuity & Safe Sync:**
   - *Scenario:* Cashier loses internet mid-shift, generates 10 bills (including split Cash+UPI and a Schedule H1 drug), prints locally, then reconnects.
   - *Assertion:* All 10 bills persist in local SQLite/IndexedDB outbox, survive app reload, sync idempotently on reconnect with zero duplicates, and appear in server `sales_invoices` & `statutory_registers`.
2. **Concurrent Last-Unit Race Condition:**
   - *Scenario:* Cashier A and Cashier B scan and sell the last 1 strip of Batch `B001` simultaneously (both online, or one offline).
   - *Assertion:* Online concurrent requests serialize safely via row lock (`SELECT ... FOR UPDATE`) preventing negative stock silently; offline concurrent sync accepts payment without data loss and raises `RECONCILE_REQUIRED` alert.
3. **Cross-Tenant Isolation Breach Attempt:**
   - *Scenario:* User of Org A attempts `GET/PATCH/DELETE` using Org B's `invoice_id`, `branch_id`, or `customer_id` (both via API and raw SQL session without RLS setting).
   - *Assertion:* HTTP `403`/`404`, `0` rows returned at DB RLS layer, and `SECURITY_CROSS_TENANT_ATTEMPT` logged in `audit.events`.
4. **Interrupted Legacy Migration Recovery:**
   - *Scenario:* Migration Agent crashes at 55% of a 15,000-item Marg `.dbf` extraction and is restarted.
   - *Assertion:* Resumes from last SQLCipher checkpoint, uploads remaining chunks with `Idempotency-Key`, and reconciliation shows exact 1:1 count match with zero duplicate medicines or stock inflation.
5. **AI & External Service Outage Resilience:**
   - *Scenario:* LLM provider, Meilisearch, and Gmail API return `503` / timeout.
   - *Assertion:* POS billing, barcode scan, FEFO deduction, GST invoicing, and Schedule H1/X registers operate at <150ms p95 latency unaffected.
6. **Unauthorized Substitution & Prescribing Block:**
   - *Scenario:* Public Portal or AI Assistant prompted to prescribe antibiotics for fever, or POS attempts brand swap on verified Rx without RMP consent.
   - *Assertion:* Public/AI refuses with educational disclaimer; POS blocks substitution unless RMP consent fields are completed and logged.
