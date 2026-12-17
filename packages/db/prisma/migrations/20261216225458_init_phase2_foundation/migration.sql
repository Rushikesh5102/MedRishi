-- Bootstrap pgcrypto & RFC 9562 UUIDv7 function (portable across shadow & fresh DBs)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.uuid_generate_v7()
RETURNS uuid
AS $$
DECLARE
  unix_ts_ms bytea;
  uuid_bytes bytea;
BEGIN
  unix_ts_ms = substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3);
  uuid_bytes = unix_ts_ms || gen_random_bytes(10);
  uuid_bytes = set_byte(uuid_bytes, 6, (get_byte(uuid_bytes, 6) & 15) | 112);
  uuid_bytes = set_byte(uuid_bytes, 8, (get_byte(uuid_bytes, 8) & 63) | 128);
  RETURN encode(uuid_bytes, 'hex')::uuid;
END
$$
LANGUAGE plpgsql
VOLATILE;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "audit";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "platform";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "tenant";

-- CreateEnum
CREATE TYPE "platform"."PlatformRoleCode" AS ENUM ('SUPER_ADMIN', 'PLATFORM_ENGINEER', 'CATALOG_CURATOR', 'SUPPORT_AUDITED');

-- CreateEnum
CREATE TYPE "platform"."PlatformUserStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "tenant"."OrganizationStatus" AS ENUM ('TRIAL', 'ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "tenant"."SubscriptionPlanCode" AS ENUM ('STARTER', 'GROWTH', 'CHAIN', 'ENTERPRISE');

-- CreateEnum
CREATE TYPE "tenant"."GstAatoTier" AS ENUM ('BELOW_5CR', 'FROM_5_TO_10CR', 'ABOVE_10CR');

-- CreateEnum
CREATE TYPE "tenant"."LicenseFormType" AS ENUM ('FORM_20', 'FORM_21', 'FORM_20F', 'FORM_20B', 'FORM_21B', 'NDPS');

-- CreateEnum
CREATE TYPE "tenant"."TenantUserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'LOCKED');

-- CreateEnum
CREATE TYPE "tenant"."BranchAccessScope" AS ENUM ('ALL_BRANCHES', 'ASSIGNED_BRANCHES');

-- CreateEnum
CREATE TYPE "tenant"."SystemRoleCode" AS ENUM ('OWNER', 'ORGANIZATION_ADMIN', 'REGISTERED_PHARMACIST', 'BRANCH_MANAGER', 'CASHIER', 'INVENTORY_MANAGER', 'PURCHASE_MANAGER', 'ACCOUNTANT', 'CUSTOM');

-- CreateEnum
CREATE TYPE "tenant"."OverrideEffect" AS ENUM ('GRANT', 'DENY');

-- CreateEnum
CREATE TYPE "audit"."AuditActorDomain" AS ENUM ('PLATFORM', 'TENANT', 'SYSTEM');

-- CreateTable
CREATE TABLE "platform"."platform_users" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "email" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "platform"."PlatformRoleCode" NOT NULL,
    "status" "platform"."PlatformUserStatus" NOT NULL DEFAULT 'ACTIVE',
    "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "mfa_secret_encrypted" TEXT,
    "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "platform_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform"."platform_sessions" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(64) NOT NULL,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(512),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform"."feature_flags" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "key" VARCHAR(100) NOT NULL,
    "description" VARCHAR(300),
    "enabled_globally" BOOLEAN NOT NULL DEFAULT false,
    "rollout_config_json" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform"."system_announcements" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "title" VARCHAR(160) NOT NULL,
    "body" TEXT NOT NULL,
    "severity" VARCHAR(20) NOT NULL DEFAULT 'INFO',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "starts_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMPTZ(6),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "system_announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."organizations" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "name" VARCHAR(160) NOT NULL,
    "legal_entity_name" VARCHAR(200) NOT NULL,
    "slug" VARCHAR(64) NOT NULL,
    "pan" VARCHAR(10),
    "status" "tenant"."OrganizationStatus" NOT NULL DEFAULT 'TRIAL',
    "plan_code" "tenant"."SubscriptionPlanCode" NOT NULL DEFAULT 'STARTER',
    "gst_aato_tier" "tenant"."GstAatoTier" NOT NULL DEFAULT 'BELOW_5CR',
    "subscription_status" VARCHAR(32) NOT NULL DEFAULT 'TRIALING',
    "trial_ends_at" TIMESTAMPTZ(6),
    "settings_json" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."branches" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "code" VARCHAR(16) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "gstin" VARCHAR(15),
    "state_code" VARCHAR(2) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "address_line1" VARCHAR(200) NOT NULL,
    "pincode" VARCHAR(6) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."branch_licenses" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "form_type" "tenant"."LicenseFormType" NOT NULL,
    "license_number" VARCHAR(80) NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_until" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "branch_licenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."pos_terminals" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "terminal_code" VARCHAR(16) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "device_fingerprint_hash" VARCHAR(64),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_synced_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "pos_terminals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."tenant_users" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "phone_encrypted" TEXT,
    "password_hash" TEXT NOT NULL,
    "status" "tenant"."TenantUserStatus" NOT NULL DEFAULT 'ACTIVE',
    "branch_access_scope" "tenant"."BranchAccessScope" NOT NULL DEFAULT 'ASSIGNED_BRANCHES',
    "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "mfa_secret_encrypted" TEXT,
    "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "pharmacist_reg_no" VARCHAR(60),
    "state_pharmacy_council" VARCHAR(120),
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."tenant_sessions" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(64) NOT NULL,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(512),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."permissions" (
    "key" VARCHAR(80) NOT NULL,
    "module" VARCHAR(60) NOT NULL,
    "description" VARCHAR(300) NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "tenant"."roles" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "code" "tenant"."SystemRoleCode" NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(300),
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."role_permissions" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "permission_key" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."user_branch_roles" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "branch_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_branch_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."user_permission_overrides" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "permission_key" VARCHAR(80) NOT NULL,
    "effect" "tenant"."OverrideEffect" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_permission_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit"."audit_events" (
    "id" UUID NOT NULL DEFAULT public.uuid_generate_v7(),
    "actor_domain" "audit"."AuditActorDomain" NOT NULL,
    "actor_user_id" UUID,
    "organization_id" UUID,
    "branch_id" UUID,
    "action" VARCHAR(120) NOT NULL,
    "resource_type" VARCHAR(80) NOT NULL,
    "resource_id" VARCHAR(120),
    "correlation_id" VARCHAR(80) NOT NULL,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(512),
    "metadata_json" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "platform_users_email_key" ON "platform"."platform_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "platform_sessions_refresh_token_hash_key" ON "platform"."platform_sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "platform_sessions_user_id_idx" ON "platform"."platform_sessions"("user_id");

-- CreateIndex
CREATE INDEX "platform_sessions_family_id_idx" ON "platform"."platform_sessions"("family_id");

-- CreateIndex
CREATE UNIQUE INDEX "feature_flags_key_key" ON "platform"."feature_flags"("key");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "tenant"."organizations"("slug");

-- CreateIndex
CREATE INDEX "organizations_status_idx" ON "tenant"."organizations"("status");

-- CreateIndex
CREATE INDEX "branches_organization_id_idx" ON "tenant"."branches"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "branches_organization_id_code_key" ON "tenant"."branches"("organization_id", "code");

-- CreateIndex
CREATE INDEX "branch_licenses_organization_id_branch_id_idx" ON "tenant"."branch_licenses"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "branch_licenses_branch_id_form_type_license_number_key" ON "tenant"."branch_licenses"("branch_id", "form_type", "license_number");

-- CreateIndex
CREATE INDEX "pos_terminals_organization_id_branch_id_idx" ON "tenant"."pos_terminals"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "pos_terminals_branch_id_terminal_code_key" ON "tenant"."pos_terminals"("branch_id", "terminal_code");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_users_email_key" ON "tenant"."tenant_users"("email");

-- CreateIndex
CREATE INDEX "tenant_users_organization_id_idx" ON "tenant"."tenant_users"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_sessions_refresh_token_hash_key" ON "tenant"."tenant_sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "tenant_sessions_organization_id_user_id_idx" ON "tenant"."tenant_sessions"("organization_id", "user_id");

-- CreateIndex
CREATE INDEX "tenant_sessions_family_id_idx" ON "tenant"."tenant_sessions"("family_id");

-- CreateIndex
CREATE INDEX "roles_organization_id_idx" ON "tenant"."roles"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_organization_id_name_key" ON "tenant"."roles"("organization_id", "name");

-- CreateIndex
CREATE INDEX "role_permissions_organization_id_role_id_idx" ON "tenant"."role_permissions"("organization_id", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_id_permission_key_key" ON "tenant"."role_permissions"("role_id", "permission_key");

-- CreateIndex
CREATE INDEX "user_branch_roles_organization_id_user_id_idx" ON "tenant"."user_branch_roles"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_branch_roles_user_id_role_id_branch_id_key" ON "tenant"."user_branch_roles"("user_id", "role_id", "branch_id");

-- CreateIndex
CREATE INDEX "user_permission_overrides_organization_id_user_id_idx" ON "tenant"."user_permission_overrides"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_permission_overrides_user_id_permission_key_key" ON "tenant"."user_permission_overrides"("user_id", "permission_key");

-- CreateIndex
CREATE INDEX "audit_events_organization_id_created_at_idx" ON "audit"."audit_events"("organization_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_events_actor_domain_created_at_idx" ON "audit"."audit_events"("actor_domain", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_events_action_idx" ON "audit"."audit_events"("action");

-- AddForeignKey
ALTER TABLE "platform"."platform_sessions" ADD CONSTRAINT "platform_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."platform_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."system_announcements" ADD CONSTRAINT "system_announcements_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."platform_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."branches" ADD CONSTRAINT "branches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."branch_licenses" ADD CONSTRAINT "branch_licenses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."branch_licenses" ADD CONSTRAINT "branch_licenses_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."pos_terminals" ADD CONSTRAINT "pos_terminals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."pos_terminals" ADD CONSTRAINT "pos_terminals_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."tenant_users" ADD CONSTRAINT "tenant_users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."tenant_sessions" ADD CONSTRAINT "tenant_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."tenant_sessions" ADD CONSTRAINT "tenant_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tenant"."tenant_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."roles" ADD CONSTRAINT "roles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."role_permissions" ADD CONSTRAINT "role_permissions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "tenant"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."role_permissions" ADD CONSTRAINT "role_permissions_permission_key_fkey" FOREIGN KEY ("permission_key") REFERENCES "tenant"."permissions"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."user_branch_roles" ADD CONSTRAINT "user_branch_roles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."user_branch_roles" ADD CONSTRAINT "user_branch_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tenant"."tenant_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."user_branch_roles" ADD CONSTRAINT "user_branch_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "tenant"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."user_branch_roles" ADD CONSTRAINT "user_branch_roles_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "tenant"."branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."user_permission_overrides" ADD CONSTRAINT "user_permission_overrides_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "tenant"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."user_permission_overrides" ADD CONSTRAINT "user_permission_overrides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tenant"."tenant_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."user_permission_overrides" ADD CONSTRAINT "user_permission_overrides_permission_key_fkey" FOREIGN KEY ("permission_key") REFERENCES "tenant"."permissions"("key") ON DELETE CASCADE ON UPDATE CASCADE;
