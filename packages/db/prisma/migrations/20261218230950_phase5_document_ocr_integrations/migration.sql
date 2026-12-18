-- CreateEnum
CREATE TYPE "tenant"."DocumentType" AS ENUM ('PURCHASE_INVOICE', 'PRESCRIPTION', 'DELIVERY_NOTE', 'SUPPLIER_STATEMENT', 'PAYMENT_RECEIPT');

-- CreateEnum
CREATE TYPE "tenant"."DocumentSourceChannel" AS ENUM ('MANUAL_UPLOAD', 'EMAIL_FORWARD', 'GMAIL_OAUTH');

-- CreateEnum
CREATE TYPE "tenant"."DocumentJobStatus" AS ENUM ('QUEUED', 'EXTRACTED', 'NEEDS_REVIEW', 'APPROVED_TO_GRN', 'REJECTED');

-- CreateEnum
CREATE TYPE "tenant"."PrescriptionVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "tenant"."WhatsAppMessageCategory" AS ENUM ('TRANSACTIONAL', 'MARKETING_REFILL');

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

-- CreateTable
CREATE TABLE "tenant"."document_ingestion_jobs" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "document_type" "tenant"."DocumentType" NOT NULL,
    "source_channel" "tenant"."DocumentSourceChannel" NOT NULL,
    "file_name" VARCHAR(200) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "content_sha256" VARCHAR(64) NOT NULL,
    "sender_email" VARCHAR(255),
    "status" "tenant"."DocumentJobStatus" NOT NULL DEFAULT 'QUEUED',
    "ocr_engine" VARCHAR(60),
    "overall_confidence" DECIMAL(4,3),
    "extracted_json" JSONB NOT NULL DEFAULT '{}',
    "warnings_json" JSONB NOT NULL DEFAULT '[]',
    "approved_grn_id" UUID,
    "submitted_by_user_id" UUID,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_ingestion_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."prescriptions" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "customer_id" UUID,
    "patient_name" VARCHAR(120) NOT NULL,
    "prescriber_name" VARCHAR(120) NOT NULL,
    "prescriber_reg_no" VARCHAR(60),
    "rx_date" DATE NOT NULL,
    "notes" VARCHAR(500),
    "items_json" JSONB NOT NULL DEFAULT '[]',
    "safety_warnings_json" JSONB NOT NULL DEFAULT '[]',
    "verification_status" "tenant"."PrescriptionVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "pharmacist_notes" VARCHAR(500),
    "verified_by_pharmacist_id" UUID,
    "verified_at" TIMESTAMPTZ(6),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."email_integration_configs" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "forwarding_address" VARCHAR(160) NOT NULL,
    "forwarding_token" VARCHAR(64) NOT NULL,
    "allowed_sender_domains_json" JSONB NOT NULL DEFAULT '[]',
    "gmail_connected_email" VARCHAR(255),
    "gmail_refresh_token_enc" TEXT,
    "gmail_status" VARCHAR(32) NOT NULL DEFAULT 'NOT_CONFIGURED',
    "last_synced_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "email_integration_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."whatsapp_message_logs" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "category" "tenant"."WhatsAppMessageCategory" NOT NULL,
    "template_name" VARCHAR(100) NOT NULL,
    "body_preview" VARCHAR(500) NOT NULL,
    "status" VARCHAR(32) NOT NULL,
    "provider_message_id" VARCHAR(120),
    "actor_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_message_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "document_ingestion_jobs_organization_id_branch_id_created_a_idx" ON "tenant"."document_ingestion_jobs"("organization_id", "branch_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "document_ingestion_jobs_organization_id_content_sha256_key" ON "tenant"."document_ingestion_jobs"("organization_id", "content_sha256");

-- CreateIndex
CREATE INDEX "prescriptions_organization_id_branch_id_verification_status_idx" ON "tenant"."prescriptions"("organization_id", "branch_id", "verification_status");

-- CreateIndex
CREATE UNIQUE INDEX "email_integration_configs_branch_id_key" ON "tenant"."email_integration_configs"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "email_integration_configs_forwarding_address_key" ON "tenant"."email_integration_configs"("forwarding_address");

-- CreateIndex
CREATE INDEX "email_integration_configs_organization_id_idx" ON "tenant"."email_integration_configs"("organization_id");

-- CreateIndex
CREATE INDEX "whatsapp_message_logs_organization_id_created_at_idx" ON "tenant"."whatsapp_message_logs"("organization_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "tenant"."document_ingestion_jobs" ADD CONSTRAINT "document_ingestion_jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."document_ingestion_jobs" ADD CONSTRAINT "document_ingestion_jobs_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."prescriptions" ADD CONSTRAINT "prescriptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."prescriptions" ADD CONSTRAINT "prescriptions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."email_integration_configs" ADD CONSTRAINT "email_integration_configs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."email_integration_configs" ADD CONSTRAINT "email_integration_configs_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."whatsapp_message_logs" ADD CONSTRAINT "whatsapp_message_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
