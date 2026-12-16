# Changelog (CHANGELOG.md)

All notable changes to MedRishi architecture, documentation, schemas, and software will be documented in this file.

## [0.2.0] - 2026-12-17 (Phase 2 — Production Foundation)
### Added
- **Monorepo & Tooling:** Initialized Git (`main`), `pnpm` workspaces + Turborepo (`apps/web`, `apps/api`, `apps/desktop` scaffold, `apps/public-portal` scaffold, `services/migration-worker` scaffold, `packages/{types,validation,config,shared,ui,db}`).
- **Docker Infrastructure:** Added `docker-compose.yml` for `pgvector/pgvector:pg16` (localhost-bound), `redis:7-alpine` (AOF + password), `infrastructure/database/init/01_init.sh` (schemas, extensions, `uuid_generate_v7()`, non-`BYPASSRLS` `medrishi_app` role), and `infrastructure/scripts/generate-dev-env.ps1`.
- **Database & RLS:** Created Prisma multi-schema (`platform`, `tenant`, `audit`), initial migration `20261216225458_init_phase2_foundation`, `rls_and_security.sql` (`FORCE ROW LEVEL SECURITY` on all tenant tables, append-only `audit.audit_events` immutability trigger & privilege revocation, minimal `SECURITY DEFINER` auth & platform summary functions), and idempotent seed script (`18` RBAC permissions, initial Platform Super Admin, sample organization `arogya-seva-pharmacy` with `8` roles).
- **Backend Foundation (`@medrishi/api`):** NestJS modular monolith with separated Platform Auth (`/api/v1/platform/auth/*`) and Tenant Auth (`/api/v1/app/auth/*`), Argon2id hashing, AES-256-GCM field encryption, TOTP MFA endpoints, refresh token rotation with family reuse detection, Redis session revocation & rate limiting, Zod validation pipe, Helmet/CORS, Tenant Context + Permissions + Branch Access guards, Developer Control Center endpoints, and Pharmacy Admin endpoints.
- **Frontend Foundation (`@medrishi/web`):** Next.js 15 App Router UI with `@medrishi/ui` component library, Developer Control Center (`/platform/*`), and Pharmacy Administration shell (`/app/*`) with branch selector, employee & custom role/permission management, and audit log viewer.
- **Automated Tests:** Unit tests (`@medrishi/shared`, `CryptoService`) and PostgreSQL/Redis integration tests (`apps/api/test/phase2.integration.spec.ts`) covering health, auth separation, cross-tenant RLS isolation, branch-restricted RBAC, refresh replay detection, and audit immutability.

## [0.1.0] - 2026-12-17 (Phase 0 & Phase 1 Blueprint)
### Added
- Completed Phase 0 discovery and Phase 1 research/architecture documentation suite (17 files).
