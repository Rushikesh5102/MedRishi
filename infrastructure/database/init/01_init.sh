#!/bin/bash
set -euo pipefail

# Bootstrap extensions, schemas, UUIDv7 helper, and restricted non-BYPASSRLS runtime role
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
  CREATE EXTENSION IF NOT EXISTS vector;
  CREATE EXTENSION IF NOT EXISTS pg_trgm;

  CREATE SCHEMA IF NOT EXISTS platform;
  CREATE SCHEMA IF NOT EXISTS catalog;
  CREATE SCHEMA IF NOT EXISTS tenant;
  CREATE SCHEMA IF NOT EXISTS audit;

  -- RFC 9562 UUIDv7 generator in PostgreSQL 16
  CREATE OR REPLACE FUNCTION public.uuid_generate_v7()
  RETURNS uuid
  AS \$\$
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
  \$\$
  LANGUAGE plpgsql
  VOLATILE;

  DO \$\$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${POSTGRES_APP_USER}') THEN
      CREATE ROLE ${POSTGRES_APP_USER} WITH LOGIN PASSWORD '${POSTGRES_APP_PASSWORD}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
    END IF;
  END
  \$\$;

  GRANT USAGE ON SCHEMA public, platform, catalog, tenant, audit TO ${POSTGRES_APP_USER};
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO ${POSTGRES_APP_USER};
EOSQL
