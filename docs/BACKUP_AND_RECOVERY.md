# Backup, Disaster Recovery & Data Integrity Plan (BACKUP_AND_RECOVERY.md)

## 1. Recovery Objectives (RPO & RTO)

| Workload Tier | Recovery Point Objective (RPO) | Recovery Time Objective (RTO) | Mechanism |
| :--- | :--- | :--- | :--- |
| **Tier 1: Core Transactional DB (`tenant`, `audit`, `platform`)** | **<= 5 minutes** (WAL archiving / PITR) | **<= 30 minutes** | Multi-AZ Synchronous Standby + Continuous WAL streaming to encrypted off-site S3 |
| **Tier 2: Global Medicine Catalog (`catalog`)** | **<= 1 hour** | **<= 30 minutes** | Continuous PITR + reproducible Meilisearch rebuild from PostgreSQL |
| **Tier 3: Uploaded Docs (Rx, Invoices, Licences)** | **<= 15 minutes** | **<= 1 hour** | S3 Versioning + Cross-Region Replication (Mumbai → Hyderabad) + Object Lock on statutory archives |

---

## 2. 3-2-1 Backup Strategy

- **3 Copies of Data:**
  1. Primary Multi-AZ PostgreSQL volume + Synchronous Standby.
  2. Encrypted Automated Daily Base Backups + Continuous WAL segments in Primary Region Object Storage (`ap-south-1`).
  3. Cross-Region Off-Site Replicated Encrypted Copy (`ap-south-2` Hyderabad) with **Immutable Object Lock (WORM)** protecting against ransomware or compromised admin credentials.
- **2 Different Media/Control Planes:** Live Block Storage (EBS/Managed Disk) + Immutable Object Storage (S3 Glacier/Standard-IA).
- **1 Off-Site Isolated Account:** Backup vault lives in a dedicated Security/Backup AWS/GCP account to which production runtime IAM roles have **write-only (append)** permissions and **zero delete permissions**.

---

## 3. Backup Verification & Retention Policy

> **Rule:** Never mark a backup job `SUCCESS` until an automated restore verification succeeds.

- **Automated Daily Restore Drill (Staging DR Runner):**
  - Every 24 hours, an isolated DR pipeline pulls the latest base backup + WAL logs into an ephemeral encrypted PostgreSQL instance, runs `pg_checksums` / row-count sanity checks + `audit.events` hash-chain verification, logs the exact restore duration, and drops the ephemeral volume.
  - Results surface live in the **Developer Control Center → Backup Monitoring**.
- **Retention Schedule:**
  - Continuous PITR WAL logs: **35 days**.
  - Daily snapshots: **90 days**.
  - Monthly snapshots: **12 months**.
  - Annual statutory compliance snapshots (Schedule H1/X/GST/5-year Rx): **8 years** (satisfies both 5-year Pharmacy Practice Regs & GST 6–8 year audit windows).

---

## 4. Disaster Recovery Runbook Summary

1. **Single-Tenant Accidental Corruption (Logical Error):** Spin up PITR clone to timestamp `T - 1 minute`, extract verified tenant slice or inspect discrepancy, apply compensating ledger entries (never destructive overwrite).
2. **Primary DB AZ Failure:** Automatic Multi-AZ failover promotes synchronous standby (<60s); NestJS connection pools reconnect via DNS endpoint.
3. **Full Region Outage:** Execute Terraform DR workspace in `ap-south-2`, restore PostgreSQL from latest cross-region WAL archive, rehydrate Meilisearch from `catalog`, switch edge DNS, verify health checks, notify tenants via status page.
4. **Offline POS Outage Recovery:** Local POS terminals continue operating offline using local SQLite/IndexedDB snapshots; once cloud region recovers, outbox queues drain idempotently.
