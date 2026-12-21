-- AlterTable
ALTER TABLE "audit"."audit_events" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."active_ingredients" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."formulation_ingredients" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."generic_formulations" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."ingestion_candidates" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."manufacturers" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."medicine_packs" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."medicine_products" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."salt_forms" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."source_provenance" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "platform"."feature_flags" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "platform"."platform_sessions" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "platform"."platform_users" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "platform"."system_announcements" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."accounting_accounts" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."branch_licenses" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."branches" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."credit_notes" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."customers" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."document_ingestion_jobs" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."email_integration_configs" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."grn_items" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."grns" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."idempotency_keys" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."inventory_batches" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."journal_entries" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."journal_lines" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."organizations" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."pos_terminals" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."prescriptions" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."purchase_order_items" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."purchase_orders" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."role_permissions" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."roles" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."sales_invoice_items" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."sales_invoices" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."sales_payments" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."sales_returns" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."statutory_register_entries" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."stock_movements" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."stock_transfer_items" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."stock_transfers" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."supplier_payments" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."suppliers" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."tenant_medicines" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."tenant_sessions" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."tenant_users" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."user_branch_roles" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."user_permission_overrides" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "tenant"."whatsapp_message_logs" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- CreateTable
CREATE TABLE "tenant"."ai_query_logs" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID,
    "user_id" UUID NOT NULL,
    "query_text" TEXT NOT NULL,
    "intent" VARCHAR(60) NOT NULL,
    "provider_used" VARCHAR(40) NOT NULL,
    "answer_text" TEXT NOT NULL,
    "citations_json" JSONB NOT NULL DEFAULT '[]',
    "confidence_score" DECIMAL(4,3) NOT NULL DEFAULT 0.95,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_query_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog"."medical_condition_references" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "slug" VARCHAR(120) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "icd10_code" VARCHAR(16),
    "category" VARCHAR(80) NOT NULL,
    "summary" TEXT NOT NULL,
    "types_json" JSONB NOT NULL DEFAULT '[]',
    "medicine_categories_json" JSONB NOT NULL DEFAULT '[]',
    "guidelines_summary" TEXT NOT NULL,
    "safety_warnings_json" JSONB NOT NULL DEFAULT '[]',
    "clinical_resources_json" JSONB NOT NULL DEFAULT '[]',
    "is_verified" BOOLEAN NOT NULL DEFAULT true,
    "source_reference" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "medical_condition_references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog"."monographs_and_notices" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "entity_type" VARCHAR(40) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "content" TEXT NOT NULL,
    "source_name" VARCHAR(80) NOT NULL,
    "source_url" VARCHAR(500),
    "published_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "monographs_and_notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_query_logs_organization_id_created_at_idx" ON "tenant"."ai_query_logs"("organization_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "medical_condition_references_slug_key" ON "catalog"."medical_condition_references"("slug");

-- CreateIndex
CREATE INDEX "medical_condition_references_category_idx" ON "catalog"."medical_condition_references"("category");

-- CreateIndex
CREATE INDEX "monographs_and_notices_entity_type_idx" ON "catalog"."monographs_and_notices"("entity_type");

-- CreateIndex
CREATE UNIQUE INDEX "monographs_and_notices_entity_type_title_key" ON "catalog"."monographs_and_notices"("entity_type", "title");

-- AddForeignKey
ALTER TABLE "tenant"."ai_query_logs" ADD CONSTRAINT "ai_query_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
