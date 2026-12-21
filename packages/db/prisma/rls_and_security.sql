-- ============================================================================
-- MedRishi PostgreSQL Security, Privileges, Immutability & Row-Level Security
-- Executed as medrishi_owner (DDL owner). Runtime API runs as medrishi_app.
-- ============================================================================

-- 1. Grant schema and table privileges to non-BYPASSRLS runtime role (medrishi_app)
GRANT USAGE ON SCHEMA public, platform, catalog, tenant, audit TO medrishi_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform TO medrishi_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA catalog TO medrishi_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tenant TO medrishi_app;

-- Append-only immutable tables: revoke UPDATE & DELETE from runtime role
GRANT SELECT, INSERT ON audit.audit_events TO medrishi_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit.audit_events FROM PUBLIC, medrishi_app;

GRANT SELECT, INSERT ON tenant.stock_movements TO medrishi_app;
REVOKE UPDATE, DELETE, TRUNCATE ON tenant.stock_movements FROM PUBLIC, medrishi_app;

GRANT SELECT, INSERT ON tenant.statutory_register_entries TO medrishi_app;
REVOKE UPDATE, DELETE, TRUNCATE ON tenant.statutory_register_entries FROM PUBLIC, medrishi_app;

GRANT SELECT, INSERT ON tenant.journal_entries, tenant.journal_lines TO medrishi_app;
REVOKE UPDATE, DELETE, TRUNCATE ON tenant.journal_entries, tenant.journal_lines FROM PUBLIC, medrishi_app;

-- 2. Immutable triggers on append-only audit, stock ledger, statutory & accounting tables
CREATE OR REPLACE FUNCTION audit.prevent_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION '%.% is append-only/immutable: % operations are forbidden', TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit.audit_events;
CREATE TRIGGER trg_audit_events_immutable
BEFORE UPDATE OR DELETE ON audit.audit_events
FOR EACH ROW EXECUTE FUNCTION audit.prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_stock_movements_immutable ON tenant.stock_movements;
CREATE TRIGGER trg_stock_movements_immutable
BEFORE UPDATE OR DELETE ON tenant.stock_movements
FOR EACH ROW EXECUTE FUNCTION audit.prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_statutory_registers_immutable ON tenant.statutory_register_entries;
CREATE TRIGGER trg_statutory_registers_immutable
BEFORE UPDATE OR DELETE ON tenant.statutory_register_entries
FOR EACH ROW EXECUTE FUNCTION audit.prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_journal_entries_immutable ON tenant.journal_entries;
CREATE TRIGGER trg_journal_entries_immutable
BEFORE UPDATE OR DELETE ON tenant.journal_entries
FOR EACH ROW EXECUTE FUNCTION audit.prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_journal_lines_immutable ON tenant.journal_lines;
CREATE TRIGGER trg_journal_lines_immutable
BEFORE UPDATE OR DELETE ON tenant.journal_lines
FOR EACH ROW EXECUTE FUNCTION audit.prevent_audit_mutation();

-- 3. Enable and FORCE Row-Level Security on all tenant-scoped tables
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
    'user_permission_overrides',
    'tenant_medicines',
    'inventory_batches',
    'stock_movements',
    'suppliers',
    'supplier_payments',
    'purchase_orders',
    'purchase_order_items',
    'grns',
    'grn_items',
    'customers',
    'sales_invoices',
    'sales_invoice_items',
    'sales_payments',
    'sales_returns',
    'credit_notes',
    'idempotency_keys',
    'stock_transfers',
    'stock_transfer_items',
    'statutory_register_entries',
    'accounting_accounts',
    'journal_entries',
    'journal_lines',
    'document_ingestion_jobs',
    'prescriptions',
    'email_integration_configs',
    'whatsapp_message_logs',
    'ai_query_logs',
    'migration_sessions',
    'migration_staging_chunks',
    'migration_imported_records'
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

-- 3b. Catalog Schema Governance: Read-only to all, Write-only under explicit Platform Curation scope
DO $$
DECLARE
  ctbl text;
  catalog_tables text[] := ARRAY[
    'active_ingredients',
    'salt_forms',
    'generic_formulations',
    'formulation_ingredients',
    'manufacturers',
    'medicine_products',
    'medicine_packs',
    'source_provenance',
    'ingestion_candidates',
    'medical_condition_references',
    'monographs_and_notices'
  ];
BEGIN
  FOREACH ctbl IN ARRAY catalog_tables LOOP
    EXECUTE format('ALTER TABLE catalog.%I ENABLE ROW LEVEL SECURITY', ctbl);
    EXECUTE format('ALTER TABLE catalog.%I FORCE ROW LEVEL SECURITY', ctbl);
    EXECUTE format('DROP POLICY IF EXISTS rls_catalog_select ON catalog.%I', ctbl);
    EXECUTE format('DROP POLICY IF EXISTS rls_catalog_write ON catalog.%I', ctbl);
    EXECUTE format('CREATE POLICY rls_catalog_select ON catalog.%I FOR SELECT USING (true)', ctbl);
    EXECUTE format(
      'CREATE POLICY rls_catalog_write ON catalog.%I FOR ALL
       USING (current_setting(''app.current_catalog_curation'', true) = ''PLATFORM'')
       WITH CHECK (current_setting(''app.current_catalog_curation'', true) = ''PLATFORM'')',
      ctbl
    );
  END LOOP;
END
$$;

-- 4. Row-Level Security on audit.audit_events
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

CREATE OR REPLACE FUNCTION tenant.migration_lookup_by_pairing_hash(p_pairing_hash text)
RETURNS TABLE (
  id uuid,
  organization_id uuid,
  branch_id uuid,
  pairing_expires_at timestamptz,
  agent_token_hash varchar,
  status varchar
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = tenant, public
AS $$
  SELECT m.id, m.organization_id, m.branch_id, m.pairing_expires_at, m.agent_token_hash, m.status
  FROM tenant.migration_sessions m
  WHERE m.pairing_code_hash = p_pairing_hash
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION tenant.migration_lookup_by_agent_hash(p_agent_hash text)
RETURNS TABLE (
  id uuid,
  organization_id uuid,
  branch_id uuid,
  status varchar
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = tenant, public
AS $$
  SELECT m.id, m.organization_id, m.branch_id, m.status
  FROM tenant.migration_sessions m
  WHERE m.agent_token_hash = p_agent_hash
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION tenant.auth_lookup_user_by_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION tenant.auth_lookup_session_by_hash(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION tenant.migration_lookup_by_pairing_hash(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION tenant.migration_lookup_by_agent_hash(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.list_organizations_summary(text, text, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.count_organizations_summary(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.list_organization_branches_meta(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.update_organization_status(uuid, tenant."OrganizationStatus") FROM PUBLIC;

GRANT EXECUTE ON FUNCTION tenant.auth_lookup_user_by_email(text) TO medrishi_app;
GRANT EXECUTE ON FUNCTION tenant.auth_lookup_session_by_hash(text) TO medrishi_app;
GRANT EXECUTE ON FUNCTION tenant.migration_lookup_by_pairing_hash(text) TO medrishi_app;
GRANT EXECUTE ON FUNCTION tenant.migration_lookup_by_agent_hash(text) TO medrishi_app;
GRANT EXECUTE ON FUNCTION platform.list_organizations_summary(text, text, integer, integer) TO medrishi_app;
GRANT EXECUTE ON FUNCTION platform.count_organizations_summary(text, text) TO medrishi_app;
GRANT EXECUTE ON FUNCTION platform.list_organization_branches_meta(uuid) TO medrishi_app;
GRANT EXECUTE ON FUNCTION platform.update_organization_status(uuid, tenant."OrganizationStatus") TO medrishi_app;
