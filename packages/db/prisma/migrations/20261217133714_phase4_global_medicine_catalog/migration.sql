-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "catalog";

-- CreateEnum
CREATE TYPE "catalog"."CatalogVerificationStatus" AS ENUM ('VERIFIED', 'PENDING_REVIEW', 'DISPUTED', 'DEPRECATED');

-- CreateEnum
CREATE TYPE "catalog"."CatalogSourceName" AS ENUM ('CDSCO', 'NPPA', 'NLEM', 'DRUGSETU', 'MIMS', 'MANUAL_CURATION');

-- CreateEnum
CREATE TYPE "catalog"."ReleaseCharacteristic" AS ENUM ('IR', 'SR', 'XR', 'ER', 'DR', 'MD', 'CR');

-- CreateEnum
CREATE TYPE "catalog"."CandidateReviewStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED');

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
CREATE TABLE "catalog"."active_ingredients" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "inn_name" VARCHAR(160) NOT NULL,
    "normalized_name" VARCHAR(160) NOT NULL,
    "synonyms_json" JSONB NOT NULL DEFAULT '[]',
    "atc_code" VARCHAR(16),
    "therapeutic_class" VARCHAR(120),
    "is_nlem_essential" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "active_ingredients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog"."salt_forms" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "ingredient_id" UUID NOT NULL,
    "salt_name" VARCHAR(160) NOT NULL,
    "normalized_salt_name" VARCHAR(160) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "salt_forms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog"."generic_formulations" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "dosage_form" VARCHAR(60) NOT NULL,
    "route" VARCHAR(60) NOT NULL DEFAULT 'Oral',
    "release_characteristic" "catalog"."ReleaseCharacteristic" NOT NULL DEFAULT 'IR',
    "composition_summary" VARCHAR(500) NOT NULL,
    "canonical_string" VARCHAR(500) NOT NULL,
    "composition_signature_hash" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "generic_formulations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog"."formulation_ingredients" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "formulation_id" UUID NOT NULL,
    "ingredient_id" UUID NOT NULL,
    "salt_form_id" UUID,
    "strength_value" DECIMAL(14,4) NOT NULL,
    "strength_unit" VARCHAR(24) NOT NULL,

    CONSTRAINT "formulation_ingredients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog"."manufacturers" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "legal_name" VARCHAR(180) NOT NULL,
    "normalized_name" VARCHAR(180) NOT NULL,
    "country" VARCHAR(60) NOT NULL DEFAULT 'India',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manufacturers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog"."medicine_products" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "brand_name" VARCHAR(160) NOT NULL,
    "normalized_brand_name" VARCHAR(160) NOT NULL,
    "formulation_id" UUID NOT NULL,
    "manufacturer_id" UUID NOT NULL,
    "marketer_id" UUID,
    "schedule_class" "tenant"."MedicineScheduleClass" NOT NULL DEFAULT 'OTC',
    "is_banned" BOOLEAN NOT NULL DEFAULT false,
    "ban_notification_ref" VARCHAR(200),
    "verification_status" "catalog"."CatalogVerificationStatus" NOT NULL DEFAULT 'VERIFIED',
    "last_verified_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "medicine_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog"."medicine_packs" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "product_id" UUID NOT NULL,
    "pack_label" VARCHAR(80) NOT NULL,
    "units_per_pack" INTEGER NOT NULL DEFAULT 10,
    "gtin_barcode" VARCHAR(64),
    "hsn_code" VARCHAR(12) NOT NULL DEFAULT '3004',
    "default_gst_rate" DECIMAL(5,2) NOT NULL DEFAULT 12,
    "mrp_reference" DECIMAL(12,2),
    "nppa_ceiling_price" DECIMAL(12,2),
    "is_nlem_scheduled" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "medicine_packs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog"."source_provenance" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "entity_type" VARCHAR(60) NOT NULL,
    "entity_id" UUID NOT NULL,
    "source_name" "catalog"."CatalogSourceName" NOT NULL,
    "source_record_id" VARCHAR(120) NOT NULL,
    "source_url" VARCHAR(500),
    "captured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "raw_payload_json" JSONB NOT NULL DEFAULT '{}',
    "approved_by_platform_user_id" UUID,

    CONSTRAINT "source_provenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog"."ingestion_candidates" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "source_name" "catalog"."CatalogSourceName" NOT NULL,
    "source_record_id" VARCHAR(120) NOT NULL,
    "brand_name" VARCHAR(160) NOT NULL,
    "composition_signature_hash" VARCHAR(64) NOT NULL,
    "payload_json" JSONB NOT NULL,
    "duplicate_product_id" UUID,
    "status" "catalog"."CandidateReviewStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "review_notes" VARCHAR(500),
    "submitted_by_user_id" UUID,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ingestion_candidates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "active_ingredients_normalized_name_key" ON "catalog"."active_ingredients"("normalized_name");

-- CreateIndex
CREATE INDEX "active_ingredients_therapeutic_class_idx" ON "catalog"."active_ingredients"("therapeutic_class");

-- CreateIndex
CREATE INDEX "active_ingredients_atc_code_idx" ON "catalog"."active_ingredients"("atc_code");

-- CreateIndex
CREATE UNIQUE INDEX "salt_forms_ingredient_id_normalized_salt_name_key" ON "catalog"."salt_forms"("ingredient_id", "normalized_salt_name");

-- CreateIndex
CREATE UNIQUE INDEX "generic_formulations_composition_signature_hash_key" ON "catalog"."generic_formulations"("composition_signature_hash");

-- CreateIndex
CREATE INDEX "generic_formulations_composition_signature_hash_idx" ON "catalog"."generic_formulations"("composition_signature_hash");

-- CreateIndex
CREATE INDEX "formulation_ingredients_formulation_id_idx" ON "catalog"."formulation_ingredients"("formulation_id");

-- CreateIndex
CREATE INDEX "formulation_ingredients_ingredient_id_idx" ON "catalog"."formulation_ingredients"("ingredient_id");

-- CreateIndex
CREATE UNIQUE INDEX "manufacturers_normalized_name_key" ON "catalog"."manufacturers"("normalized_name");

-- CreateIndex
CREATE INDEX "medicine_products_formulation_id_idx" ON "catalog"."medicine_products"("formulation_id");

-- CreateIndex
CREATE INDEX "medicine_products_normalized_brand_name_idx" ON "catalog"."medicine_products"("normalized_brand_name");

-- CreateIndex
CREATE UNIQUE INDEX "medicine_products_normalized_brand_name_formulation_id_manu_key" ON "catalog"."medicine_products"("normalized_brand_name", "formulation_id", "manufacturer_id");

-- CreateIndex
CREATE UNIQUE INDEX "medicine_packs_gtin_barcode_key" ON "catalog"."medicine_packs"("gtin_barcode");

-- CreateIndex
CREATE INDEX "medicine_packs_gtin_barcode_idx" ON "catalog"."medicine_packs"("gtin_barcode");

-- CreateIndex
CREATE UNIQUE INDEX "medicine_packs_product_id_pack_label_key" ON "catalog"."medicine_packs"("product_id", "pack_label");

-- CreateIndex
CREATE INDEX "source_provenance_entity_type_entity_id_idx" ON "catalog"."source_provenance"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "ingestion_candidates_status_created_at_idx" ON "catalog"."ingestion_candidates"("status", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ingestion_candidates_source_name_source_record_id_key" ON "catalog"."ingestion_candidates"("source_name", "source_record_id");

-- AddForeignKey
ALTER TABLE "tenant"."tenant_medicines" ADD CONSTRAINT "tenant_medicines_catalog_pack_id_fkey" FOREIGN KEY ("catalog_pack_id") REFERENCES "catalog"."medicine_packs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog"."salt_forms" ADD CONSTRAINT "salt_forms_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "catalog"."active_ingredients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog"."formulation_ingredients" ADD CONSTRAINT "formulation_ingredients_formulation_id_fkey" FOREIGN KEY ("formulation_id") REFERENCES "catalog"."generic_formulations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog"."formulation_ingredients" ADD CONSTRAINT "formulation_ingredients_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "catalog"."active_ingredients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog"."formulation_ingredients" ADD CONSTRAINT "formulation_ingredients_salt_form_id_fkey" FOREIGN KEY ("salt_form_id") REFERENCES "catalog"."salt_forms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog"."medicine_products" ADD CONSTRAINT "medicine_products_formulation_id_fkey" FOREIGN KEY ("formulation_id") REFERENCES "catalog"."generic_formulations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog"."medicine_products" ADD CONSTRAINT "medicine_products_manufacturer_id_fkey" FOREIGN KEY ("manufacturer_id") REFERENCES "catalog"."manufacturers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog"."medicine_products" ADD CONSTRAINT "medicine_products_marketer_id_fkey" FOREIGN KEY ("marketer_id") REFERENCES "catalog"."manufacturers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog"."medicine_packs" ADD CONSTRAINT "medicine_packs_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "catalog"."medicine_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
