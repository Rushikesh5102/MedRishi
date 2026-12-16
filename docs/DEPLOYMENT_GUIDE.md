# Deployment & Infrastructure Guide (DEPLOYMENT_GUIDE.md)

## 1. Local Development Topology (Docker Compose)

Local developer workstations (verified on Windows 11 with Docker `29.10.1`, Node `v24.21.0`, pnpm `12.21.0`, Python `3.14.7`) run stateful dependencies in Docker containers while running app services natively or containerized:
- `postgres`: `pgvector/pgvector:pg16` (port `5432`, schemas `platform`, `catalog`, `tenant`, `audit`)
- `redis`: `redis:7-alpine` (port `6379`, AOF enabled for BullMQ reliability)
- `meilisearch`: `getmeili/meilisearch:v1.11` (port `7700`)
- `minio`: `minio/minio` (ports `9000`/`9001` — S3-compatible local document & backup bucket)

---

## 2. Production Cloud Architecture (India Data Residency)

To satisfy Indian DPDP compliance expectations and low-latency POS performance across India, deploy primary infrastructure in **India cloud regions** (e.g., AWS `ap-south-1` Mumbai + DR replica in `ap-south-2` Hyderabad, or GCP `asia-south1` Mumbai + `asia-south2` Delhi).

```text
Internet / Pharmacies / Public Users
   │
   ▼
Cloudflare / CloudFront WAF + TLS 1.3 + DDoS Protection
   │
   ├──► Public Portal Cluster (Next.js SSR/ISR, Auto-scaling)
   ├──► Pharmacy Admin & Platform Portal (Next.js + Edge Cache)
   └──► API & Workers (Private Subnets, Multi-AZ)
           ├── NestJS API Pods (Stateless, Horizontal Auto-scale)
           ├── BullMQ Worker Pods (Queues, Sync, Alerts)
           └── Python OCR / AI Sidecars (CPU/GPU node pool)
                   │
                   ▼
        Managed PostgreSQL 16 (Multi-AZ Primary + Read Replica + PITR)
        Managed Redis (Multi-AZ) | Meilisearch HA | S3 KMS-Encrypted + Cross-Region DR
```

---

## 3. CI/CD Pipeline & Safe Schema Migrations

1. **PR Gate:** Typecheck (`tsc --noEmit`), Lint, Unit + Integration Tests (Testcontainers), Tenant Isolation Suite, SAST (`Semgrep`), Dependency Audit.
2. **Build & Sign:** Immutable Docker images tagged by Git SHA, scanned via `Trivy`, pushed to private registry.
3. **Database Migration Policy (Zero-Downtime):**
   - **Never** run destructive `DROP COLUMN` / `ALTER TYPE` directly in one release.
   - Follow **Expand-and-Contract** pattern: Expand (add nullable column/new index `CONCURRENTLY`) → Deploy app dual-read/write → Backfill in batches → Contract in subsequent release.
   - Automated pre-deploy backup snapshot triggered before every production migration job.
4. **Canary & Rollback:** Blue/green or canary rollout (10% → 50% → 100%) monitored via Prometheus error-rate & p95 latency alerts (`>1% 5xx` triggers automatic rollback).

---

## 4. Observability Stack
- **Logs:** Structured JSON logs (`pino`) with `requestId`, `organizationId` (never PII/Rx plaintext), shipped to Loki / CloudWatch.
- **Metrics:** Prometheus + Grafana dashboards (POS latency, BullMQ queue depth, DB connection pool, RLS query time, backup age).
- **Error Tracking:** Self-hosted Sentry / GlitchTip (PII scrubbing enabled).
- **Health Endpoints:** `/health/live` (process up) and `/health/ready` (Postgres, Redis, disk check) + Developer Control Center deep diagnostics.
