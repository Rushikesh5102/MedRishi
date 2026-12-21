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
ALTER TABLE "catalog"."medical_condition_references" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."medicine_packs" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."medicine_products" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

-- AlterTable
ALTER TABLE "catalog"."monographs_and_notices" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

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
ALTER TABLE "tenant"."ai_query_logs" ALTER COLUMN "id" SET DEFAULT public.uuid_generate_v7();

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
CREATE TABLE "tenant"."migration_sessions" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "source_software" VARCHAR(40) NOT NULL,
    "extraction_method" VARCHAR(40) NOT NULL,
    "pairing_code_hash" VARCHAR(64) NOT NULL,
    "pairing_expires_at" TIMESTAMPTZ(6) NOT NULL,
    "agent_token_hash" VARCHAR(64),
    "agent_hostname" VARCHAR(120),
    "status" VARCHAR(32) NOT NULL DEFAULT 'PAIRED',
    "source_counts_json" JSONB NOT NULL DEFAULT '{}',
    "domain_classification_json" JSONB NOT NULL DEFAULT '[]',
    "imported_counts_json" JSONB NOT NULL DEFAULT '{}',
    "last_checkpoint_chunk_seq" INTEGER NOT NULL DEFAULT 0,
    "committed_at" TIMESTAMPTZ(6),
    "rolled_back_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "migration_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."migration_staging_chunks" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "chunk_seq" INTEGER NOT NULL,
    "entity_type" VARCHAR(32) NOT NULL,
    "idempotency_key" UUID NOT NULL,
    "sha256_hash" VARCHAR(64) NOT NULL,
    "row_count" INTEGER NOT NULL,
    "payload_json" JSONB NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'STAGED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "migration_staging_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."migration_imported_records" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "entity_type" VARCHAR(32) NOT NULL,
    "target_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "migration_imported_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "migration_sessions_pairing_code_hash_key" ON "tenant"."migration_sessions"("pairing_code_hash");

-- CreateIndex
CREATE UNIQUE INDEX "migration_sessions_agent_token_hash_key" ON "tenant"."migration_sessions"("agent_token_hash");

-- CreateIndex
CREATE INDEX "migration_sessions_organization_id_created_at_idx" ON "tenant"."migration_sessions"("organization_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "migration_staging_chunks_organization_id_session_id_idx" ON "tenant"."migration_staging_chunks"("organization_id", "session_id");

-- CreateIndex
CREATE UNIQUE INDEX "migration_staging_chunks_session_id_idempotency_key_key" ON "tenant"."migration_staging_chunks"("session_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "migration_staging_chunks_session_id_chunk_seq_key" ON "tenant"."migration_staging_chunks"("session_id", "chunk_seq");

-- CreateIndex
CREATE INDEX "migration_imported_records_organization_id_session_id_entit_idx" ON "tenant"."migration_imported_records"("organization_id", "session_id", "entity_type");

-- AddForeignKey
ALTER TABLE "tenant"."migration_sessions" ADD CONSTRAINT "migration_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."migration_staging_chunks" ADD CONSTRAINT "migration_staging_chunks_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "tenant"."migration_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."migration_imported_records" ADD CONSTRAINT "migration_imported_records_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "tenant"."migration_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
