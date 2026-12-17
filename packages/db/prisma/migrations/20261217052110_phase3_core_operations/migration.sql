-- CreateEnum
CREATE TYPE "tenant"."MedicineScheduleClass" AS ENUM ('OTC', 'H', 'H1', 'X', 'G', 'NDPS', 'C_C1');

-- CreateEnum
CREATE TYPE "tenant"."StockMovementType" AS ENUM ('OPENING', 'PURCHASE_GRN', 'SALE_POS', 'SALE_RETURN', 'PURCHASE_RETURN', 'TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT_DAMAGE', 'ADJUSTMENT_EXPIRED', 'ADJUSTMENT_AUDIT');

-- CreateEnum
CREATE TYPE "tenant"."PaymentMethod" AS ENUM ('CASH', 'UPI', 'CARD', 'CREDIT_ACCOUNT', 'CREDIT_NOTE');

-- CreateEnum
CREATE TYPE "tenant"."SalesSyncStatus" AS ENUM ('ONLINE', 'OFFLINE_SYNCED', 'RECONCILE_REQUIRED');

-- CreateEnum
CREATE TYPE "tenant"."PurchaseOrderStatus" AS ENUM ('OPEN', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "tenant"."StockTransferStatus" AS ENUM ('DISPATCHED', 'RECEIVED');

-- CreateEnum
CREATE TYPE "tenant"."StatutoryRegisterType" AS ENUM ('SCHEDULE_H1', 'SCHEDULE_X', 'NDPS');

-- CreateEnum
CREATE TYPE "tenant"."AccountType" AS ENUM ('ASSET', 'LIABILITY', 'INCOME', 'EXPENSE');

-- AlterTable
ALTER TABLE "audit"."audit_events" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "platform"."feature_flags" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "platform"."platform_sessions" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "platform"."platform_users" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "platform"."system_announcements" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."branch_licenses" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."branches" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."organizations" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."pos_terminals" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."role_permissions" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."roles" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."tenant_sessions" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."tenant_users" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."user_branch_roles" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."user_permission_overrides" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- CreateTable
CREATE TABLE "tenant"."tenant_medicines" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "catalog_pack_id" UUID,
    "local_sku" VARCHAR(40) NOT NULL,
    "barcode" VARCHAR(64),
    "brand_name" VARCHAR(160) NOT NULL,
    "generic_composition" VARCHAR(300) NOT NULL,
    "manufacturer_name" VARCHAR(160),
    "dosage_form" VARCHAR(60) NOT NULL DEFAULT 'Tablet',
    "pack_label" VARCHAR(80) NOT NULL DEFAULT 'Strip of 10',
    "units_per_pack" INTEGER NOT NULL DEFAULT 10,
    "hsn_code" VARCHAR(12) NOT NULL DEFAULT '3004',
    "gst_rate" DECIMAL(5,2) NOT NULL DEFAULT 12,
    "schedule_class" "tenant"."MedicineScheduleClass" NOT NULL DEFAULT 'OTC',
    "min_stock_level" INTEGER NOT NULL DEFAULT 10,
    "reorder_qty" INTEGER NOT NULL DEFAULT 50,
    "rack_location" VARCHAR(60),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_medicines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."inventory_batches" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "tenant_medicine_id" UUID NOT NULL,
    "batch_number" VARCHAR(60) NOT NULL,
    "mfg_date" DATE,
    "expiry_date" DATE NOT NULL,
    "mrp" DECIMAL(12,2) NOT NULL,
    "purchase_rate" DECIMAL(12,2) NOT NULL,
    "ptr" DECIMAL(12,2),
    "current_qty_units" INTEGER NOT NULL DEFAULT 0,
    "is_quarantined" BOOLEAN NOT NULL DEFAULT false,
    "quarantine_reason" VARCHAR(200),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "inventory_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."stock_movements" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "movement_type" "tenant"."StockMovementType" NOT NULL,
    "qty_delta_units" INTEGER NOT NULL,
    "balance_after_units" INTEGER NOT NULL,
    "unit_cost" DECIMAL(12,2) NOT NULL,
    "reference_type" VARCHAR(60) NOT NULL,
    "reference_id" VARCHAR(100) NOT NULL,
    "reason_code" VARCHAR(200),
    "actor_user_id" UUID NOT NULL,
    "client_idempotency_key" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."suppliers" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "gstin" VARCHAR(15),
    "drug_license_no" VARCHAR(80),
    "phone" VARCHAR(20),
    "email" VARCHAR(255),
    "address" VARCHAR(300),
    "state_code" VARCHAR(2) NOT NULL DEFAULT '27',
    "payment_terms_days" INTEGER NOT NULL DEFAULT 30,
    "outstanding_balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."supplier_payments" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "payment_mode" VARCHAR(24) NOT NULL,
    "reference_no" VARCHAR(80),
    "notes" VARCHAR(300),
    "actor_user_id" UUID NOT NULL,
    "paid_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supplier_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."purchase_orders" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "po_number" VARCHAR(32) NOT NULL,
    "status" "tenant"."PurchaseOrderStatus" NOT NULL DEFAULT 'OPEN',
    "expected_date" DATE,
    "notes" VARCHAR(400),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."purchase_order_items" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "purchase_order_id" UUID NOT NULL,
    "tenant_medicine_id" UUID NOT NULL,
    "ordered_qty_units" INTEGER NOT NULL,
    "expected_unit_rate" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."grns" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "purchase_order_id" UUID,
    "grn_number" VARCHAR(32) NOT NULL,
    "supplier_invoice_no" VARCHAR(60) NOT NULL,
    "supplier_invoice_date" DATE NOT NULL,
    "subtotal_taxable" DECIMAL(14,2) NOT NULL,
    "gst_total" DECIMAL(14,2) NOT NULL,
    "net_total" DECIMAL(14,2) NOT NULL,
    "received_by_id" UUID NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."grn_items" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "grn_id" UUID NOT NULL,
    "tenant_medicine_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "batch_number" VARCHAR(60) NOT NULL,
    "expiry_date" DATE NOT NULL,
    "billed_qty_units" INTEGER NOT NULL,
    "free_qty_units" INTEGER NOT NULL DEFAULT 0,
    "purchase_rate_per_unit" DECIMAL(12,2) NOT NULL,
    "effective_unit_cost" DECIMAL(12,2) NOT NULL,
    "mrp_per_unit" DECIMAL(12,2) NOT NULL,
    "discount_pct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "gst_rate" DECIMAL(5,2) NOT NULL,
    "taxable_amount" DECIMAL(14,2) NOT NULL,
    "gst_amount" DECIMAL(14,2) NOT NULL,
    "net_line_total" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "grn_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."customers" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "phone_encrypted" TEXT NOT NULL,
    "phone_hash" VARCHAR(64) NOT NULL,
    "address" VARCHAR(300),
    "allergies_json" JSONB NOT NULL DEFAULT '[]',
    "dpdp_transactional_consent" BOOLEAN NOT NULL DEFAULT true,
    "dpdp_marketing_consent" BOOLEAN NOT NULL DEFAULT false,
    "consent_timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consent_notice_version" VARCHAR(32) NOT NULL DEFAULT 'v1.0-IN',
    "outstanding_balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."sales_invoices" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "customer_id" UUID,
    "cashier_user_id" UUID NOT NULL,
    "invoice_number" VARCHAR(32) NOT NULL,
    "client_txn_uuid" UUID NOT NULL,
    "terminal_code" VARCHAR(16),
    "buyer_gstin" VARCHAR(15),
    "place_of_supply_state_code" VARCHAR(2) NOT NULL,
    "patient_name" VARCHAR(120),
    "patient_address" VARCHAR(240),
    "prescriber_name" VARCHAR(120),
    "prescriber_address" VARCHAR(240),
    "prescription_ref_no" VARCHAR(80),
    "subtotal_taxable" DECIMAL(14,2) NOT NULL,
    "discount_total" DECIMAL(14,2) NOT NULL,
    "cgst_total" DECIMAL(14,2) NOT NULL,
    "sgst_total" DECIMAL(14,2) NOT NULL,
    "igst_total" DECIMAL(14,2) NOT NULL,
    "round_off" DECIMAL(8,2) NOT NULL,
    "grand_total" DECIMAL(14,2) NOT NULL,
    "cogs_total" DECIMAL(14,2) NOT NULL,
    "sync_status" "tenant"."SalesSyncStatus" NOT NULL DEFAULT 'ONLINE',
    "billed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."sales_invoice_items" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "sales_invoice_id" UUID NOT NULL,
    "tenant_medicine_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "medicine_name" VARCHAR(160) NOT NULL,
    "batch_number" VARCHAR(60) NOT NULL,
    "expiry_date" DATE NOT NULL,
    "hsn_code" VARCHAR(12) NOT NULL,
    "quantity_units" INTEGER NOT NULL,
    "mrp_per_unit" DECIMAL(12,2) NOT NULL,
    "unit_selling_price" DECIMAL(12,2) NOT NULL,
    "discount_pct" DECIMAL(5,2) NOT NULL,
    "discount_amount" DECIMAL(12,2) NOT NULL,
    "gst_rate" DECIMAL(5,2) NOT NULL,
    "taxable_value" DECIMAL(14,2) NOT NULL,
    "cgst_amount" DECIMAL(12,2) NOT NULL,
    "sgst_amount" DECIMAL(12,2) NOT NULL,
    "igst_amount" DECIMAL(12,2) NOT NULL,
    "line_total" DECIMAL(14,2) NOT NULL,
    "unit_cost" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "sales_invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."sales_payments" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "sales_invoice_id" UUID NOT NULL,
    "method" "tenant"."PaymentMethod" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "reference_no" VARCHAR(80),
    "paid_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."sales_returns" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "sales_invoice_id" UUID NOT NULL,
    "return_number" VARCHAR(32) NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "refund_total" DECIMAL(14,2) NOT NULL,
    "processed_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."credit_notes" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "sales_return_id" UUID NOT NULL,
    "credit_note_number" VARCHAR(32) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."idempotency_keys" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "key" VARCHAR(120) NOT NULL,
    "scope" VARCHAR(60) NOT NULL,
    "response_json" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."stock_transfers" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "transfer_number" VARCHAR(32) NOT NULL,
    "from_branch_id" UUID NOT NULL,
    "to_branch_id" UUID NOT NULL,
    "status" "tenant"."StockTransferStatus" NOT NULL DEFAULT 'DISPATCHED',
    "notes" VARCHAR(300),
    "dispatched_by_id" UUID NOT NULL,
    "received_by_id" UUID,
    "dispatched_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "received_at" TIMESTAMPTZ(6),

    CONSTRAINT "stock_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."stock_transfer_items" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "stock_transfer_id" UUID NOT NULL,
    "source_batch_id" UUID NOT NULL,
    "tenant_medicine_id" UUID NOT NULL,
    "batch_number" VARCHAR(60) NOT NULL,
    "qty_units" INTEGER NOT NULL,

    CONSTRAINT "stock_transfer_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."statutory_register_entries" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "register_type" "tenant"."StatutoryRegisterType" NOT NULL,
    "serial_no" INTEGER NOT NULL,
    "entry_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sales_invoice_id" UUID NOT NULL,
    "invoice_number" VARCHAR(32) NOT NULL,
    "patient_name" VARCHAR(120) NOT NULL,
    "patient_address" VARCHAR(240) NOT NULL,
    "prescriber_name" VARCHAR(120) NOT NULL,
    "prescriber_address" VARCHAR(240) NOT NULL,
    "drug_name" VARCHAR(160) NOT NULL,
    "batch_number" VARCHAR(60) NOT NULL,
    "qty_supplied" INTEGER NOT NULL,
    "opening_balance" INTEGER NOT NULL,
    "closing_balance" INTEGER NOT NULL,
    "dispensed_by_user_id" UUID NOT NULL,
    "retention_until" DATE NOT NULL,

    CONSTRAINT "statutory_register_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."accounting_accounts" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "code" VARCHAR(16) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "account_type" "tenant"."AccountType" NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "accounting_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."journal_entries" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID,
    "entry_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reference_type" VARCHAR(60) NOT NULL,
    "reference_id" VARCHAR(100) NOT NULL,
    "description" VARCHAR(300) NOT NULL,
    "actor_user_id" UUID NOT NULL,

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."journal_lines" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "journal_entry_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT "journal_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tenant_medicines_organization_id_barcode_idx" ON "tenant"."tenant_medicines"("organization_id", "barcode");

-- CreateIndex
CREATE INDEX "tenant_medicines_organization_id_brand_name_idx" ON "tenant"."tenant_medicines"("organization_id", "brand_name");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_medicines_organization_id_local_sku_key" ON "tenant"."tenant_medicines"("organization_id", "local_sku");

-- CreateIndex
CREATE INDEX "inventory_batches_organization_id_branch_id_tenant_medicine_idx" ON "tenant"."inventory_batches"("organization_id", "branch_id", "tenant_medicine_id", "expiry_date");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_batches_branch_id_tenant_medicine_id_batch_number_key" ON "tenant"."inventory_batches"("branch_id", "tenant_medicine_id", "batch_number");

-- CreateIndex
CREATE INDEX "stock_movements_organization_id_branch_id_created_at_idx" ON "tenant"."stock_movements"("organization_id", "branch_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "stock_movements_batch_id_created_at_idx" ON "tenant"."stock_movements"("batch_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "suppliers_organization_id_name_idx" ON "tenant"."suppliers"("organization_id", "name");

-- CreateIndex
CREATE INDEX "supplier_payments_organization_id_supplier_id_idx" ON "tenant"."supplier_payments"("organization_id", "supplier_id");

-- CreateIndex
CREATE INDEX "purchase_orders_organization_id_branch_id_idx" ON "tenant"."purchase_orders"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_organization_id_po_number_key" ON "tenant"."purchase_orders"("organization_id", "po_number");

-- CreateIndex
CREATE INDEX "purchase_order_items_organization_id_purchase_order_id_idx" ON "tenant"."purchase_order_items"("organization_id", "purchase_order_id");

-- CreateIndex
CREATE INDEX "grns_organization_id_branch_id_received_at_idx" ON "tenant"."grns"("organization_id", "branch_id", "received_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "grns_organization_id_grn_number_key" ON "tenant"."grns"("organization_id", "grn_number");

-- CreateIndex
CREATE INDEX "grn_items_organization_id_grn_id_idx" ON "tenant"."grn_items"("organization_id", "grn_id");

-- CreateIndex
CREATE INDEX "customers_organization_id_full_name_idx" ON "tenant"."customers"("organization_id", "full_name");

-- CreateIndex
CREATE UNIQUE INDEX "customers_organization_id_phone_hash_key" ON "tenant"."customers"("organization_id", "phone_hash");

-- CreateIndex
CREATE INDEX "sales_invoices_organization_id_branch_id_billed_at_idx" ON "tenant"."sales_invoices"("organization_id", "branch_id", "billed_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "sales_invoices_organization_id_client_txn_uuid_key" ON "tenant"."sales_invoices"("organization_id", "client_txn_uuid");

-- CreateIndex
CREATE UNIQUE INDEX "sales_invoices_organization_id_invoice_number_key" ON "tenant"."sales_invoices"("organization_id", "invoice_number");

-- CreateIndex
CREATE INDEX "sales_invoice_items_organization_id_sales_invoice_id_idx" ON "tenant"."sales_invoice_items"("organization_id", "sales_invoice_id");

-- CreateIndex
CREATE INDEX "sales_payments_organization_id_sales_invoice_id_idx" ON "tenant"."sales_payments"("organization_id", "sales_invoice_id");

-- CreateIndex
CREATE INDEX "sales_returns_organization_id_branch_id_idx" ON "tenant"."sales_returns"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "sales_returns_organization_id_return_number_key" ON "tenant"."sales_returns"("organization_id", "return_number");

-- CreateIndex
CREATE UNIQUE INDEX "credit_notes_sales_return_id_key" ON "tenant"."credit_notes"("sales_return_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_notes_organization_id_credit_note_number_key" ON "tenant"."credit_notes"("organization_id", "credit_note_number");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_organization_id_scope_key_key" ON "tenant"."idempotency_keys"("organization_id", "scope", "key");

-- CreateIndex
CREATE INDEX "stock_transfers_organization_id_from_branch_id_to_branch_id_idx" ON "tenant"."stock_transfers"("organization_id", "from_branch_id", "to_branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfers_organization_id_transfer_number_key" ON "tenant"."stock_transfers"("organization_id", "transfer_number");

-- CreateIndex
CREATE INDEX "stock_transfer_items_organization_id_stock_transfer_id_idx" ON "tenant"."stock_transfer_items"("organization_id", "stock_transfer_id");

-- CreateIndex
CREATE INDEX "statutory_register_entries_organization_id_branch_id_regist_idx" ON "tenant"."statutory_register_entries"("organization_id", "branch_id", "register_type", "entry_date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "statutory_register_entries_branch_id_register_type_serial_n_key" ON "tenant"."statutory_register_entries"("branch_id", "register_type", "serial_no");

-- CreateIndex
CREATE INDEX "accounting_accounts_organization_id_idx" ON "tenant"."accounting_accounts"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "accounting_accounts_organization_id_code_key" ON "tenant"."accounting_accounts"("organization_id", "code");

-- CreateIndex
CREATE INDEX "journal_entries_organization_id_entry_date_idx" ON "tenant"."journal_entries"("organization_id", "entry_date" DESC);

-- CreateIndex
CREATE INDEX "journal_lines_organization_id_account_id_idx" ON "tenant"."journal_lines"("organization_id", "account_id");

-- AddForeignKey
ALTER TABLE "tenant"."tenant_medicines" ADD CONSTRAINT "tenant_medicines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."inventory_batches" ADD CONSTRAINT "inventory_batches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."inventory_batches" ADD CONSTRAINT "inventory_batches_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."inventory_batches" ADD CONSTRAINT "inventory_batches_tenant_medicine_id_fkey" FOREIGN KEY ("tenant_medicine_id") REFERENCES "tenant"."tenant_medicines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."stock_movements" ADD CONSTRAINT "stock_movements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."stock_movements" ADD CONSTRAINT "stock_movements_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."stock_movements" ADD CONSTRAINT "stock_movements_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "tenant"."inventory_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."suppliers" ADD CONSTRAINT "suppliers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."supplier_payments" ADD CONSTRAINT "supplier_payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."supplier_payments" ADD CONSTRAINT "supplier_payments_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "tenant"."suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."purchase_orders" ADD CONSTRAINT "purchase_orders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."purchase_orders" ADD CONSTRAINT "purchase_orders_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."purchase_orders" ADD CONSTRAINT "purchase_orders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "tenant"."suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."purchase_order_items" ADD CONSTRAINT "purchase_order_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."purchase_order_items" ADD CONSTRAINT "purchase_order_items_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "tenant"."purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."purchase_order_items" ADD CONSTRAINT "purchase_order_items_tenant_medicine_id_fkey" FOREIGN KEY ("tenant_medicine_id") REFERENCES "tenant"."tenant_medicines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."grns" ADD CONSTRAINT "grns_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."grns" ADD CONSTRAINT "grns_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."grns" ADD CONSTRAINT "grns_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "tenant"."suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."grns" ADD CONSTRAINT "grns_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "tenant"."purchase_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."grn_items" ADD CONSTRAINT "grn_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."grn_items" ADD CONSTRAINT "grn_items_grn_id_fkey" FOREIGN KEY ("grn_id") REFERENCES "tenant"."grns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."grn_items" ADD CONSTRAINT "grn_items_tenant_medicine_id_fkey" FOREIGN KEY ("tenant_medicine_id") REFERENCES "tenant"."tenant_medicines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."customers" ADD CONSTRAINT "customers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_invoices" ADD CONSTRAINT "sales_invoices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_invoices" ADD CONSTRAINT "sales_invoices_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_invoices" ADD CONSTRAINT "sales_invoices_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "tenant"."customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_invoice_items" ADD CONSTRAINT "sales_invoice_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_invoice_items" ADD CONSTRAINT "sales_invoice_items_sales_invoice_id_fkey" FOREIGN KEY ("sales_invoice_id") REFERENCES "tenant"."sales_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_invoice_items" ADD CONSTRAINT "sales_invoice_items_tenant_medicine_id_fkey" FOREIGN KEY ("tenant_medicine_id") REFERENCES "tenant"."tenant_medicines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_invoice_items" ADD CONSTRAINT "sales_invoice_items_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "tenant"."inventory_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_payments" ADD CONSTRAINT "sales_payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_payments" ADD CONSTRAINT "sales_payments_sales_invoice_id_fkey" FOREIGN KEY ("sales_invoice_id") REFERENCES "tenant"."sales_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_returns" ADD CONSTRAINT "sales_returns_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_returns" ADD CONSTRAINT "sales_returns_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."sales_returns" ADD CONSTRAINT "sales_returns_sales_invoice_id_fkey" FOREIGN KEY ("sales_invoice_id") REFERENCES "tenant"."sales_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."credit_notes" ADD CONSTRAINT "credit_notes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."credit_notes" ADD CONSTRAINT "credit_notes_sales_return_id_fkey" FOREIGN KEY ("sales_return_id") REFERENCES "tenant"."sales_returns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."idempotency_keys" ADD CONSTRAINT "idempotency_keys_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."stock_transfers" ADD CONSTRAINT "stock_transfers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."stock_transfers" ADD CONSTRAINT "stock_transfers_from_branch_id_fkey" FOREIGN KEY ("from_branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."stock_transfers" ADD CONSTRAINT "stock_transfers_to_branch_id_fkey" FOREIGN KEY ("to_branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_stock_transfer_id_fkey" FOREIGN KEY ("stock_transfer_id") REFERENCES "tenant"."stock_transfers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_source_batch_id_fkey" FOREIGN KEY ("source_batch_id") REFERENCES "tenant"."inventory_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."statutory_register_entries" ADD CONSTRAINT "statutory_register_entries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."statutory_register_entries" ADD CONSTRAINT "statutory_register_entries_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."accounting_accounts" ADD CONSTRAINT "accounting_accounts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."journal_entries" ADD CONSTRAINT "journal_entries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."journal_entries" ADD CONSTRAINT "journal_entries_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."journal_lines" ADD CONSTRAINT "journal_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."journal_lines" ADD CONSTRAINT "journal_lines_journal_entry_id_fkey" FOREIGN KEY ("journal_entry_id") REFERENCES "tenant"."journal_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."journal_lines" ADD CONSTRAINT "journal_lines_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "tenant"."accounting_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
