# Enterprise Security Architecture (SECURITY.md)

## 1. Security Tenets
1. **Strict Multi-Tenant Isolation (Defense-in-Depth):** Application RBAC + NestJS Tenant Context + PostgreSQL `FORCE ROW LEVEL SECURITY` + separate DB schemas (`platform`, `catalog`, `tenant`, `audit`).
2. **Zero Implicit Platform Access to Tenant PII:** Platform developers authenticate against `platform.users` and cannot read `tenant.*` patient, Rx, or financial tables. Break-glass support requires a tenant owner-generated time-limited cryptographic token (max 2 hours) logged in `audit.events` and visible in the tenant's own Audit Log.
3. **Fail-Closed Defaults:** Unset `app.current_organization_id` or missing permission claims deny access (`0` rows / `403 Forbidden`).

---

## 2. Authentication & Session Security
- **Password Hashing:** `Argon2id` (memory >= 64 MiB, iterations >= 3).
- **Tokens:** Short-lived JWT Access Tokens (15 min) + opaque Rotating Refresh Tokens stored hashed (SHA-256) in Redis/PostgreSQL with family-reuse detection (automatic session family revocation on replay).
- **Audience & Key Segregation:** Separate signing keys and `aud` claims for Platform Control Center vs Pharmacy Admin/POS vs Migration Agent.
- **MFA:** Mandatory TOTP/WebAuthn for all Platform Developers, Organization Owners, Administrators, and Registered Pharmacists performing Schedule X/H1 approvals or bulk exports.
- **POS Terminal Binding:** Offline POS terminals register a hardware-bound device key so stolen tokens cannot silently sync/pull snapshots from unauthorized machines.

---

## 3. Initial RBAC Matrix (Configurable Per Organization & Branch)

| Role | POS Billing | Sales Return / Void | Inventory Adjust | Purchase / GRN | Rx Verify & Sch X/H1 | Accounting & GST | Employee / RBAC | Audit / Export |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Owner** | Full | Full | Full | Full | View (Full if Reg. Pharm.) | Full | Full | Full |
| **Administrator** | Full | Full | Full | Full | View | Full | Full (except Owner) | Full |
| **Registered Pharmacist** | Full | Approve | Request | Verify | **Full (Dispense & Sign)** | View | None | Compliance Export |
| **Pharmacy Manager** | Full | Approve | Approve | Full | View | Reports | Branch Staff | Branch Audit |
| **Cashier** | Create/Print | Request | None | None | Capture Rx Only | None | None | Own Shift |
| **Inventory Manager** | View | None | Full | Receive GRN | None | None | None | Stock Logs |
| **Purchase Manager** | View | None | None | Full (PO/GRN/Supplier) | None | Payables View | None | Purchase Logs |
| **Accountant** | View | Credit Note | None | Invoice Match | None | **Full** | None | Financial/GST |

*Note: Statutory dispensing of Schedule H/H1/X medicines always requires an active Registered Pharmacist linkage on the branch/shift, regardless of custom role edits.*

---

## 4. Cryptography, Secrets & File Security
- **In Transit:** TLS 1.3 enforced; HSTS preload; internal service-to-service TLS in cloud VPC.
- **At Rest:** Cloud KMS-managed AES-256 encryption for PostgreSQL volumes, S3/MinIO objects, and automated backups.
- **Column-Level Encryption (Envelope AES-256-GCM):** Applied to OAuth refresh tokens (Gmail), API credentials, patient phone numbers (`phone_encrypted` + HMAC-SHA256 `phone_hash` for exact lookup), and Migration Agent staging SQLite (SQLCipher).
- **Secrets Management:** HashiCorp Vault / AWS Secrets Manager / GCP Secret Manager; zero secrets in `.env` committed to git or bundled in Next.js `NEXT_PUBLIC_*` variables.
- **File Uploads:** Magic-byte validation, strict size limits, image re-encoding/stripping EXIF where unnecessary, ClamAV malware scanning in async quarantine bucket before processing.

---

## 5. Immutable Audit Logging & Vulnerability Management
- **`audit.events` Table:** Append-only (`REVOKE UPDATE, DELETE` at DB role level) capturing `actor_type`, `actor_id`, `organization_id`, `branch_id`, `action`, `resource_type`, `resource_id`, `before_hash`, `after_jsonb`, `ip_address`, `user_agent`, `prev_event_hash`, `event_hash` (tamper-evident hash chain).
- **CI/CD Security Gates:** `pnpm audit`, Dependabot/Renovate, SAST (Semgrep/ESLint security rules), container image scanning (Trivy), and OWASP ZAP automated DAST ahead of Gmail CASA assessment.
