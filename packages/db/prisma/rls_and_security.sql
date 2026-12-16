-- ============================================================================
-- MedRishi PostgreSQL Security, Privileges, Immutability & Row-Level Security
-- Executed as medrishi_owner (DDL owner). Runtime API runs as medrishi_app.
-- ============================================================================

-- 1. Grant schema and table privileges to non-BYPASSRLS runtime role (medrishi_app)
GRANT USAGE ON SCHEMA public, platform, tenant, audit TO medrishi_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform TO medrishi_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tenant TO medrishi_app;

-- Audit table is strictly append-only for runtime role
GRANT SELECT, INSERT ON audit.audit_events TO medrishi_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit.audit_events FROM PUBLIC, medrishi_app;

-- 2. Immutable trigger on audit.audit_events (defense even against owner mistakes)
CREATE OR REPLACE FUNCTION audit.prevent_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit.audit_events is immutable: % operations are forbidden', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit.audit_events;
CREATE TRIGGER trg_audit_events_immutable
BEFORE UPDATE OR DELETE ON audit.audit_events
FOR EACH ROW
EXECUTE FUNCTION audit.prevent_audit_mutation();

-- 3. Enable and FORCE Row-Level Security on all tenant-scoped tables
-- Reference table tenant.permissions is global read-only to app role
REVOKE INSERT, UPDATE, DELETE ON tenant.permissions FROM medrishi_app;
GRANT SELECT ON tenant.permissions TO medrishi_app;

ALTER TABLE tenant.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant.organizations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_tenant_organizations ON tenant.organizations;
CREATE POLICY rls_tenant_organizations ON tenant.organizations
  USING (id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

DO $$
DECLARE
  tbl text;
  tenant_tables text[] := ARRAY[
    'branches',
    'branch_licenses',
    'pos_terminals',
    'tenant_users',
    'tenant_sessions',
    'roles',
    'role_permissions',
    'user_branch_roles',
    'user_permission_overrides'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE tenant.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE tenant.%I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS rls_tenant_isolation ON tenant.%I', tbl);
    EXECUTE format(
      'CREATE POLICY rls_tenant_isolation ON tenant.%I
       USING (organization_id = NULLIF(current_setting(''app.current_organization_id'', true), '''')::uuid)
       WITH CHECK (organization_id = NULLIF(current_setting(''app.current_organization_id'', true), '''')::uuid)',
      tbl
    );
  END LOOP;
END
$$;

-- 4. Row-Level Security on audit.audit_events
-- Tenants can read only their own organization events.
-- Platform Control Center (app.current_audit_scope = 'PLATFORM') can read only PLATFORM-domain events.
ALTER TABLE audit.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit.audit_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_audit_select ON audit.audit_events;
CREATE POLICY rls_audit_select ON audit.audit_events
  FOR SELECT
  USING (
    (
      NULLIF(current_setting('app.current_organization_id', true), '')::uuid IS NOT NULL
      AND organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid
    )
    OR (
      current_setting('app.current_audit_scope', true) = 'PLATFORM'
      AND actor_domain = 'PLATFORM'
    )
  );

DROP POLICY IF EXISTS rls_audit_insert ON audit.audit_events;
CREATE POLICY rls_audit_insert ON audit.audit_events
  FOR INSERT
  WITH CHECK (
    (
      NULLIF(current_setting('app.current_organization_id', true), '')::uuid IS NOT NULL
      AND organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid
    )
    OR (
      current_setting('app.current_audit_scope', true) = 'PLATFORM'
      AND actor_domain = 'PLATFORM'
    )
    OR (
      current_setting('app.allow_system_audit_insert', true) = 'true'
    )
  );

-- 5. Minimal SECURITY DEFINER functions for pre-auth lookup & restricted Platform metadata views
-- These prevent cross-tenant table scans while supporting email-based login & platform org management.

CREATE OR REPLACE FUNCTION tenant.auth_lookup_user_by_email(p_email text)
RETURNS TABLE (
  id uuid,
  organization_id uuid,
  email varchar,
  full_name varchar,
  password_hash text,
  status tenant."TenantUserStatus",
  branch_access_scope tenant."BranchAccessScope",
  mfa_enabled boolean,
  failed_login_attempts integer,
  locked_until timestamptz,
  organization_status tenant."OrganizationStatus",
  organization_name varchar
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = tenant, public
AS $$
  SELECT
    u.id,
    u.organization_id,
    u.email,
    u.full_name,
    u.password_hash,
    u.status,
    u.branch_access_scope,
    u.mfa_enabled,
    u.failed_login_attempts,
    u.locked_until,
    o.status AS organization_status,
    o.name AS organization_name
  FROM tenant.tenant_users u
  JOIN tenant.organizations o ON o.id = u.organization_id
  WHERE lower(u.email) = lower(p_email)
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION tenant.auth_lookup_session_by_hash(p_token_hash text)
RETURNS TABLE (
  id uuid,
  organization_id uuid,
  user_id uuid,
  family_id uuid,
  expires_at timestamptz,
  revoked_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = tenant, public
AS $$
  SELECT
    s.id,
    s.organization_id,
    s.user_id,
    s.family_id,
    s.expires_at,
    s.revoked_at
  FROM tenant.tenant_sessions s
  WHERE s.refresh_token_hash = p_token_hash
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION platform.list_organizations_summary(
  p_status text DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  name varchar,
  legal_entity_name varchar,
  slug varchar,
  pan varchar,
  status tenant."OrganizationStatus",
  plan_code tenant."SubscriptionPlanCode",
  gst_aato_tier tenant."GstAatoTier",
  subscription_status varchar,
  trial_ends_at timestamptz,
  branch_count bigint,
  employee_count bigint,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = tenant, platform, public
AS $$
  SELECT
    o.id,
    o.name,
    o.legal_entity_name,
    o.slug,
    o.pan,
    o.status,
    o.plan_code,
    o.gst_aato_tier,
    o.subscription_status,
    o.trial_ends_at,
    (SELECT count(*) FROM tenant.branches b WHERE b.organization_id = o.id) AS branch_count,
    (SELECT count(*) FROM tenant.tenant_users u WHERE u.organization_id = o.id) AS employee_count,
    o.created_at,
    o.updated_at
  FROM tenant.organizations o
  WHERE (p_status IS NULL OR o.status::text = p_status)
    AND (
      p_search IS NULL
      OR o.name ILIKE '%' || p_search || '%'
      OR o.slug ILIKE '%' || p_search || '%'
      OR o.legal_entity_name ILIKE '%' || p_search || '%'
    )
  ORDER BY o.created_at DESC
  LIMIT GREATEST(1, LEAST(p_limit, 100))
  OFFSET GREATEST(0, p_offset);
$$;

CREATE OR REPLACE FUNCTION platform.count_organizations_summary(
  p_status text DEFAULT NULL,
  p_search text DEFAULT NULL
)
RETURNS bigint
LANGUAGE sql
SECURITY DEFINER
SET search_path = tenant, platform, public
AS $$
  SELECT count(*)
  FROM tenant.organizations o
  WHERE (p_status IS NULL OR o.status::text = p_status)
    AND (
      p_search IS NULL
      OR o.name ILIKE '%' || p_search || '%'
      OR o.slug ILIKE '%' || p_search || '%'
      OR o.legal_entity_name ILIKE '%' || p_search || '%'
    );
$$;

CREATE OR REPLACE FUNCTION platform.list_organization_branches_meta(p_org_id uuid)
RETURNS TABLE (
  id uuid,
  code varchar,
  name varchar,
  state_code varchar,
  city varchar,
  is_active boolean,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = tenant, platform, public
AS $$
  SELECT b.id, b.code, b.name, b.state_code, b.city, b.is_active, b.created_at
  FROM tenant.branches b
  WHERE b.organization_id = p_org_id
  ORDER BY b.created_at ASC;
$$;

CREATE OR REPLACE FUNCTION platform.update_organization_status(
  p_org_id uuid,
  p_status tenant."OrganizationStatus"
)
RETURNS TABLE (
  id uuid,
  status tenant."OrganizationStatus",
  updated_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = tenant, platform, public
AS $$
  UPDATE tenant.organizations
  SET status = p_status, updated_at = now()
  WHERE id = p_org_id
  RETURNING id, status, updated_at;
$$;

REVOKE ALL ON FUNCTION tenant.auth_lookup_user_by_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION tenant.auth_lookup_session_by_hash(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.list_organizations_summary(text, text, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.count_organizations_summary(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.list_organization_branches_meta(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.update_organization_status(uuid, tenant."OrganizationStatus") FROM PUBLIC;

GRANT EXECUTE ON FUNCTION tenant.auth_lookup_user_by_email(text) TO medrishi_app;
GRANT EXECUTE ON FUNCTION tenant.auth_lookup_session_by_hash(text) TO medrishi_app;
GRANT EXECUTE ON FUNCTION platform.list_organizations_summary(text, text, integer, integer) TO medrishi_app;
GRANT EXECUTE ON FUNCTION platform.count_organizations_summary(text, text) TO medrishi_app;
GRANT EXECUTE ON FUNCTION platform.list_organization_branches_meta(uuid) TO medrishi_app;
GRANT EXECUTE ON FUNCTION platform.update_organization_status(uuid, tenant."OrganizationStatus") TO medrishi_app;
