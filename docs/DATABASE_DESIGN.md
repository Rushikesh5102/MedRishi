# Database Design & ER Architecture (DATABASE_DESIGN.md)

## 1. Schema Isolation Strategy

PostgreSQL 16 (with `pgvector`, `pg_trgm`, and `pgcrypto` extensions) is organized into four logical schemas to prevent accidental cross-boundary joins or writes:

| Schema | Purpose | Access Pattern |
| :--- | :--- | :--- |
| **`platform`** | Platform operators, SaaS plans, subscriptions, feature flags, incident/deployment logs, system health | Platform Control API only |
| **`catalog`** | Global Medicine Database (ingredients, salts, formulations, brands, manufacturers, packs, regulatory schedules, NPPA prices, interactions, disease info) | Platform curation write; Tenant & Public read-only |
| **`tenant`** | Multi-tenant pharmacy data (orgs, branches, staff, inventory, batches, movements, POS sales, purchases, suppliers, customers, prescriptions, accounting, statutory registers, Gmail/OCR drafts) | Tenant API with mandatory `FORCE ROW LEVEL SECURITY` |
| **`audit`** | Append-only, hash-chained immutable audit logs and security events | Insert-only via trusted app role; no `UPDATE`/`DELETE` grants |

---

## 2. Core Entity-Relationship Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ BRANCHES : has
    ORGANIZATIONS ||--o{ TENANT_USERS : employs
    BRANCHES ||--o{ BRANCH_LICENSES : holds
    BRANCHES ||--o{ POS_TERMINALS : registers
    BRANCHES ||--o{ INVENTORY_BATCHES : stocks
    BRANCHES ||--o{ SALES_INVOICES : issues
    BRANCHES ||--o{ PURCHASE_INVOICES : receives

    ACTIVE_INGREDIENTS ||--o{ FORMULATION_INGREDIENTS : composes
    SALT_FORMS ||--o{ FORMULATION_INGREDIENTS : specifies
    GENERIC_FORMULATIONS ||--o{ FORMULATION_INGREDIENTS : contains
    GENERIC_FORMULATIONS ||--o{ MEDICINE_PRODUCTS : realizes
    MANUFACTURERS ||--o{ MEDICINE_PRODUCTS : manufactures
    MEDICINE_PRODUCTS ||--o{ MEDICINE_PACKS : packaged_as

    MEDICINE_PACKS ||--o{ TENANT_MEDICINES : linked_to
    TENANT_MEDICINES ||--o{ INVENTORY_BATCHES : batch_of
    INVENTORY_BATCHES ||--o{ STOCK_MOVEMENTS : ledger_entries
    SALES_INVOICES ||--o{ SALES_INVOICE_ITEMS : line_items
    SALES_INVOICE_ITEMS }o--|| INVENTORY_BATCHES : deducts
    PURCHASE_INVOICES ||--o{ PURCHASE_INVOICE_ITEMS : line_items
    PURCHASE_INVOICE_ITEMS }o--|| INVENTORY_BATCHES : creates_or_adds

    CUSTOMERS ||--o{ PRESCRIPTIONS : has
    PRESCRIPTIONS ||--o{ SALES_INVOICES : authorizes
    SALES_INVOICES ||--o{ STATUTORY_REGISTER_ENTRIES : logs_H1_X_NDPS
```

---

## 3. Global Medicine Database (`catalog` Schema)

Separates pharmaceutical science from commercial packaging and pharmacy inventory:

1. `catalog.active_ingredients` — `id`, `inn_name` (normalized lowercase), `synonyms[]`, `atc_code`, `therapeutic_class`, `is_nlem_essential`.
2. `catalog.salt_forms` — `id`, `ingredient_id`, `salt_name` (e.g., `amoxicillin trihydrate`, `atorvastatin calcium`), `molecular_ratio`.
3. `catalog.generic_formulations` — `id`, `dosage_form` (`tablet`, `capsule`, `syrup`, `injection`, etc.), `route` (`oral`, `iv`, `topical`, etc.), `release_characteristic` (`IR`, `SR`, `XR`, `ER`, `DR`, `MD`), `composition_signature_hash` (deterministic SHA-256 of sorted `ingredient_id + salt_id + normalized_strength + dosage_form + route + release` for O(1) exact composition matching!).
4. `catalog.formulation_ingredients` — `formulation_id`, `ingredient_id`, `salt_form_id`, `strength_value` (`numeric(14,4)`), `strength_unit` (`mg`, `mcg`, `ml`, `IU`, `%`), `basis_note`.
5. `catalog.manufacturers` & `catalog.marketers` — `id`, `legal_name`, `normalized_name`, `license_ref`, `country`.
6. `catalog.medicine_products` — `id`, `brand_name`, `normalized_brand_name`, `formulation_id`, `manufacturer_id`, `marketer_id`, `schedule_class` (`OTC`, `H`, `H1`, `X`, `G`, `NDPS`, `C_C1`), `is_banned`, `ban_notification_ref`, `verification_status` (`VERIFIED`, `PENDING_REVIEW`, `DISPUTED`, `DEPRECATED`), `last_verified_at`.
7. `catalog.medicine_packs` — `id`, `product_id`, `pack_label` (e.g. `"Strip of 10 Tablets"`), `units_per_pack`, `gtin_barcode`, `hsn_code`, `default_gst_rate`, `mrp_reference`, `nppa_ceiling_price`, `is_nlem_scheduled`.
8. `catalog.source_provenance` — `id`, `entity_type`, `entity_id`, `source_name` (`CDSCO`, `NPPA`, `DRUGSETU`, `MIMS`, `MANUAL_CURATION`), `source_record_id`, `source_url`, `captured_at`, `raw_payload_jsonb`, `approved_by_platform_user_id`.
9. `catalog.monographs_and_notices` — Official safety warnings, recall alerts, educational disease summaries, FAQs, and `embedding vector(1536)` for RAG.

---

## 4. Multi-Tenant Pharmacy Schema (`tenant` Schema)

Every table includes `organization_id UUID NOT NULL` (and `branch_id UUID` where applicable).

### Core Tenancy, Licences & RBAC
- `tenant.organizations` — `id`, `name`, `legal_entity_name`, `pan`, `gst_aato_tier` (`BELOW_5CR`, `5_TO_10CR`, `ABOVE_10CR`), `status` (`ACTIVE`, `SUSPENDED`, `TRIAL`).
- `tenant.branches` — `id`, `organization_id`, `code`, `name`, `gstin`, `state_code`, `address_jsonb`, `is_active`.
- `tenant.branch_licenses` — `id`, `organization_id`, `branch_id`, `form_type` (`FORM_20`, `FORM_21`, `FORM_20F`, `FORM_20B`, `FORM_21B`, `NDPS`), `license_number`, `valid_from`, `valid_until`, `document_object_key`.
- `tenant.employees` & `tenant.registered_pharmacists` — Links staff to `user_id`, `pharmacy_council_reg_no`, `state_council`, `reg_valid_until`.
- `tenant.roles`, `tenant.permissions`, `tenant.role_permissions`, `tenant.user_branch_roles` — Supports 8 base roles + per-user granular permission overrides.

### Inventory, Batches & Immutable Stock Ledger
- `tenant.tenant_medicines` — `id`, `organization_id`, `catalog_pack_id` (nullable if custom unverified), `local_sku`, `display_name`, `hsn_code`, `gst_rate`, `schedule_class`, `min_stock_level`, `reorder_qty`, `rack_location`, `verification_status`.
- `tenant.inventory_batches` — `id`, `organization_id`, `branch_id`, `tenant_medicine_id`, `batch_number`, `mfg_date`, `expiry_date`, `mrp`, `purchase_rate`, `ptr`, `pts`, `current_qty_units` (materialized cache synced inside same TX as ledger), `is_quarantined`, `recall_status`.
- `tenant.stock_movements` (**Append-Only Ledger**):
  - `id` (UUIDv7), `organization_id`, `branch_id`, `batch_id`, `movement_type` (`OPENING`, `PURCHASE_GRN`, `SALE_POS`, `SALE_RETURN`, `PURCHASE_RETURN`, `TRANSFER_OUT`, `TRANSFER_IN`, `ADJUSTMENT_DAMAGE`, `ADJUSTMENT_EXPIRED`, `ADJUSTMENT_AUDIT`, `MIGRATION_OPENING`), `qty_delta_units` (`integer`, +/-), `balance_after_units`, `unit_cost`, `reference_type`, `reference_id`, `reason_code`, `actor_user_id`, `client_idempotency_key`, `created_at`.
  - **DB Constraint/Trigger:** Rejects `UPDATE` and `DELETE` on `tenant.stock_movements`.

### POS, Billing, Purchases & Accounting
- `tenant.sales_invoices` & `tenant.sales_invoice_items` — `invoice_number`, `terminal_id`, `client_txn_uuid`, `customer_id`, `prescription_id`, `pharmacist_id`, `subtotal`, `discount_total`, `cgst_total`, `sgst_total`, `igst_total`, `round_off`, `grand_total`, `payment_status`, `irn_number`, `irn_qr_payload`, `sync_status` (`ONLINE`, `OFFLINE_SYNCED`, `RECONCILE_REQUIRED`).
- `tenant.sales_payments` — Supports split payments (`CASH`, `UPI`, `CARD`, `CREDIT_ACCOUNT`, `CREDIT_NOTE`).
- `tenant.sales_returns` & `tenant.credit_notes` — Linked to original `sales_invoice_id` and batch.
- `tenant.suppliers`, `tenant.purchase_orders`, `tenant.purchase_invoices`, `tenant.grns`, `tenant.grn_items` — Tracks `billed_qty`, `free_qty`, `effective_unit_cost`, `discount_pct`, `gst_breakup`, `source_channel` (`MANUAL`, `OCR_UPLOAD`, `GMAIL_OAUTH`, `EMAIL_FORWARD`).
- `tenant.accounting_accounts`, `tenant.journal_entries`, `tenant.journal_lines` — Balanced double-entry ledger (`SUM(debit) == SUM(credit)` enforced by deferred constraint trigger).

### Compliance, Prescriptions, Privacy & Automation
- `tenant.customers` — `id`, `organization_id`, `name`, `phone_encrypted`, `phone_hash` (for search), `allergies_jsonb`, `dpdp_transactional_consent`, `dpdp_marketing_consent`, `consent_timestamp`, `consent_notice_version`, `erasure_requested_at`.
- `tenant.prescriptions` — `id`, `organization_id`, `branch_id`, `customer_id`, `prescriber_name`, `prescriber_reg_no`, `prescriber_address`, `rx_date`, `image_object_key`, `ocr_extracted_jsonb`, `verification_status` (`PENDING`, `VERIFIED`, `REJECTED`), `verified_by_pharmacist_id`, `verified_at`.
- `tenant.statutory_registers` — Immutable rows for `SCHEDULE_H1`, `SCHEDULE_X`, `NDPS`, recording `serial_no`, `entry_date`, `patient_name`, `patient_address`, `prescriber_name`, `prescriber_address`, `drug_name`, `batch_no`, `qty_supplied`, `opening_balance`, `closing_balance`, `pharmacist_id`, `retention_until` (`+3 yrs` or `+5 yrs`).
- `tenant.document_ingestion_jobs` — Tracks Gmail/Email/Upload OCR jobs, extracted JSON, field confidence, matched `catalog_pack_id`s, and human approval status.
- `tenant.migration_jobs` & `tenant.migration_reconciliations` — Tracks desktop agent sessions, source ERP, checkpoints, classification (`RECOVERED`, `PARTIAL`, `RECONSTRUCTED`, `NEEDS_REVIEW`, `UNAVAILABLE`), and rollback snapshots.

---

## 5. PostgreSQL Row-Level Security (RLS) Pattern

```sql
ALTER TABLE tenant.sales_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant.sales_invoices FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_sales ON tenant.sales_invoices
  USING (
    organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid
  )
  WITH CHECK (
    organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid
  );
```

- If `app.current_organization_id` is unset or empty, `NULLIF` evaluates to `NULL`, and `organization_id = NULL` evaluates to `UNKNOWN` (fail-closed: **zero rows returned, zero rows writable**).
- The application database role (`medrishi_app`) is explicitly **NOT** a `SUPERUSER` and does **NOT** have `BYPASSRLS`.

---

## 6. Indexing Strategy
- **POS Barcode & Prefix Lookup:** `CREATE INDEX idx_packs_gtin ON catalog.medicine_packs (gtin_barcode);` and GIN `pg_trgm` on `tenant.tenant_medicines (display_name gin_trgm_ops)`.
- **FEFO Batch Allocation:** `CREATE INDEX idx_batches_fefo ON tenant.inventory_batches (organization_id, branch_id, tenant_medicine_id, expiry_date ASC) WHERE current_qty_units > 0 AND is_quarantined = false;`
- **Exact Composition Lookup:** `CREATE INDEX idx_formulations_sig ON catalog.generic_formulations (composition_signature_hash);`
- **RAG Vector Search:** `CREATE INDEX idx_monographs_vec ON catalog.monographs_and_notices USING hnsw (embedding vector_cosine_ops);`
