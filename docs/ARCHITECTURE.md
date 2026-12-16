# System Architecture Document (ARCHITECTURE.md)

## 1. Architectural Style: Modular Monolith + Specialized Workers

MedRishi follows a **Modular Monolith** architecture inside a `pnpm` + `Turborepo` monorepo, avoiding premature microservices while preserving strict domain boundaries and horizontal scalability for async workloads.

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        DCC["Developer Control Center\n(Next.js /platform)"]
        ADMIN["Pharmacy Admin & POS\n(Next.js PWA + Tauri POS Bridge)"]
        PUB["Public Medicine Portal\n(Next.js SSR/ISR)"]
        MIG["Windows Migration Agent\n(Tauri + Python Worker)"]
    end

    subgraph Edge["Edge & Gateway Layer"]
        CDN["CDN / WAF / TLS 1.3"]
        NGINX["Reverse Proxy / Rate Limiter"]
    end

    subgraph Core["Backend Core (NestJS Modular Monolith)"]
        AUTH["Auth & RBAC Module\n(Platform vs Tenant Isolation)"]
        POS["POS & Billing Module\n(ACID + Idempotency)"]
        INV["Inventory & Batch Module\n(FEFO + Movement Ledger)"]
        PUR["Purchase, GRN & Supplier"]
        ACC["Accounting & GST Module"]
        COMP["Compliance & Registers\n(Sch H/H1/X/NDPS + DPDP)"]
        MED["Medicine Intelligence\n(4-Cat Match + Catalog Sync)"]
        AI["AI Assistant & RAG Router"]
        INT["Integrations\n(Gmail, WhatsApp, IRP)"]
        PLAT["Platform Control Module"]
    end

    subgraph Workers["Async Workers & Sidecars"]
        BULL["BullMQ Workers\n(Sync, Alerts, Mail, Reports)"]
        PYOCR["Python Document & AI Service\n(FastAPI + PaddleOCR)"]
    end

    subgraph Data["Persistence & Search Layer"]
        PG[("PostgreSQL 16 + pgvector\nRLS Multi-Tenancy")]
        REDIS[("Redis 7\nCache, Queues, Rate Limits")]
        MEILI[("Meilisearch\nTypo-Tolerant Drug Search")]
        OBJ[("S3 / MinIO\nEncrypted Docs & Backups")]
    end

    DCC & ADMIN & PUB & MIG --> CDN --> NGINX --> Core
    Core --> PG
    Core --> REDIS
    Core --> MEILI
    Core --> OBJ
    Core <--> BULL
    BULL <--> PYOCR
    BULL --> PG
    BULL --> OBJ
```

---

## 2. Monorepo Workspace Layout (Implemented in Phase 2)

```text
MedRishi/
├── apps/
│   ├── web/                 # Next.js 15 App Router (Pharmacy Admin & Developer Control Center)
│   ├── api/                 # NestJS 11 Modular Monolith REST API
│   ├── desktop/             # [Phase 3/7 Scaffold] Tauri POS Bridge
│   └── public-portal/       # [Phase 8 Scaffold] SEO Public Medicine Portal
├── packages/
│   ├── db/                  # Prisma schema, migrations, RLS SQL & seeders
│   ├── types/               # Shared TypeScript domain & JWT/API contracts
│   ├── validation/          # Shared Zod validation schemas
│   ├── config/              # Zod-validated environment configuration
│   ├── shared/              # Canonical RBAC roles/permissions & RFC 9562 UUIDv7
│   └── ui/                  # Shared Tailwind + Lucide React UI primitives
├── services/
│   └── migration-worker/    # [Phase 7 Scaffold] Python Windows Migration Worker
├── infrastructure/
│   ├── docker/              # API Dockerfile
│   ├── database/init/       # PostgreSQL role/extension/UUIDv7 bootstrap script
│   └── scripts/             # Dev environment generator
├── tests/                   # Test documentation (integration suite in apps/api/test)
└── docs/                    # Architecture, Security, Compliance, Data, Migration specs
```

---

## 3. Module Boundaries & Dependency Rules

1. **Strict Ownership:** Each NestJS module owns its tables and exposes TypeScript service interfaces; cross-module writes go through domain services or transactional events (never cross-module raw SQL updates).
2. **Domain Separation:**
   - `/api/platform/*` — Accepts only Platform JWTs (`aud: medrishi-platform`). Cannot query tenant private PII without an explicit, time-bound tenant-approved break-glass token.
   - `/api/app/*` — Accepts Tenant JWTs (`aud: medrishi-app`), binds `organization_id` and `branch_id` into PostgreSQL transaction context via `SET LOCAL`.
   - `/api/public/*` — Unauthenticated, rate-limited, queries only `catalog` schema verified projections and `public_cms` educational tables.
3. **Resilience Boundary (AI & External Degradation):**
   - `POS`, `Inventory`, `Purchases`, `Accounting`, and `Statutory Registers` have **zero runtime dependency** on LLMs, Meilisearch, DrugSetu, Gmail, or WhatsApp.
   - If Meilisearch is down, POS medicine search automatically falls back to PostgreSQL `pg_trgm` / FTS (or local SQLite/IndexedDB when offline).

---

## 4. Offline-Capable POS & Synchronization Architecture

```mermaid
sequenceDiagram
    participant U as Cashier / POS UI
    participant LDB as Local Store (SQLite / IndexedDB)
    participant OUT as Local Outbox Queue
    participant API as MedRishi Cloud API
    participant PG as PostgreSQL (Server Ledger)

    Note over U,LDB: Internet Disconnected
    U->>LDB: Scan Barcode & Checkout (FEFO Batch Pick)
    LDB->>LDB: BEGIN TX: Insert Local Sale + Deduct Snapshot + Queue Outbox (client_txn_uuid)
    LDB-->>U: Print ESC/POS Receipt (Terminal Seq: BR1-T02-00041)

    Note over OUT,PG: Connectivity Restored
    OUT->>API: POST /api/app/pos/sync (Idempotency-Key: client_txn_uuid)
    API->>PG: BEGIN TX: Check idempotency_keys -> Validate Batch & Regs -> Append Stock Movement & Ledger
    alt Stock Sufficient
        PG-->>API: 201 Created (Synced)
        API-->>OUT: Ack + Server Invoice ID
        OUT->>LDB: Mark Outbox SYNCED
    else Concurrent Oversell (Batch Qty < 0)
        PG-->>API: 200 OK (Accepted with RECONCILE_REQUIRED flag)
        API-->>OUT: Synced + Stock Variance Alert raised for Manager
    end
```

### Key Offline Rules
1. **Terminal Registration & Sequence Allocation:** Each offline POS terminal is issued a unique `terminal_code` (e.g., `T01`) and offline invoice sequence prefix (`BR1-T01-FY26-00001`) so offline bills never collide on invoice numbers.
2. **Client UUIDs/ULIDs:** Every offline invoice, payment, and movement uses a client-generated UUIDv7/ULID as both primary reference and `Idempotency-Key`.
3. **Regulatory Guardrails Offline:** Schedule H1/X/NDPS flags, MRP ceilings, and expiry blocklists are synced in the local snapshot. Schedule X/H1 bills **still enforce** required patient/prescriber fields locally (cannot be bypassed by disconnecting Wi-Fi).
4. **Conflict Resolution:**
   - **Never overwrite server stock with offline counts.** Server stock is an append-only sum of `stock_movements`.
   - If two offline terminals sell the last strip simultaneously, both sales are accepted into the ledger (never discard completed customer payments), and an immediate **Negative-Batch Reconciliation Task** + Manager Alert is triggered.
   - Master prices/tax rates sync downstream (`server wins`) with timestamp/version watermarking.

---

## 5. AI Pharmacy Assistant & RAG Architecture

- **Provider-Independent Router:** Abstracts OpenAI / Anthropic / Gemini / self-hosted vLLM via a unified interface (`chat`, `embed`, `extractStructured`).
- **Two-Track Retrieval:**
  1. **Structured Live Business Queries:** Natural language intent → validated, parameterized read-only query templates (e.g., `expiring_batches(branch_id, days=60)`, `sales_summary(branch_id, range)`) enforcing the caller's exact `organization_id`, `branch_id`, and RBAC permissions! Never generates arbitrary raw SQL directly from LLM output onto multi-tenant tables.
  2. **Semantic RAG (`pgvector`):** Indexes verified `catalog` monographs, CDSCO/NPPA regulatory notices, and tenant-uploaded SOPs/documents (strictly partitioned by `organization_id` or `global_verified`).
- **Safety & Grounding Validator:** Every response returns source citations (`catalog_id`, `circular_id`, `report_query`), confidence indicator, and refuses diagnostic/prescriptive requests.
