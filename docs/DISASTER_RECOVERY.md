# MedRishi — Disaster Recovery & Encrypted Backup Runbook

**Last Verified:** 2026-12-21  
**Script:** `infrastructure/scripts/backup-and-verify.ps1`

## 1. Encryption Standard
- Backups are exported with `pg_dump -Fc` (PostgreSQL custom format).
- Immediately encrypted on disk using **AES-256-GCM** authenticated encryption (`node:crypto`, 12-byte random IV + 16-byte GCM authentication tag + ciphertext).
- Plaintext `.dump` files are deleted immediately after encryption and in the `finally` block.
- Decryption key is supplied **strictly via environment variable** `MEDRISHI_BACKUP_KEY` (64-char hex / 32 bytes) and is **never** stored alongside `.dump.enc` artifacts or committed to Git.
- SHA-256 checksums are emitted to `<backup>.dump.enc.sha256`.

## 2. Running the Encrypted Backup & Verification Drill
```powershell
$env:MEDRISHI_BACKUP_KEY = "<64-char-hex-key-from-vault>"
powershell -ExecutionPolicy Bypass -File .\infrastructure\scripts\backup-and-verify.ps1 -RunNegativeTests
```

Verified drill output (2026-12-21):
1. `pg_dump -Fc` completed.
2. Encrypted to `.dump.enc` with AES-256-GCM; plaintext shredded; SHA-256 generated.
3. Negative security check: **wrong key rejected** by GCM auth tag.
4. Negative security check: **tampered ciphertext rejected** by GCM auth tag.
5. Decrypted into temporary file, `pg_restore --list` verified.
6. Restored into isolated temp database (`medrishi_dr_verify_*`), **`57` tables verified**, temp DB & files dropped.

## 3. Target RPO / RTO (Production Design)
- **Target RPO:** ≤ 15 minutes (requires PostgreSQL WAL archiving / PITR in production — **NOT YET ENABLED** in local Docker Compose).
- **Target RTO:** ≤ 60 minutes for full DB restore + API cutover.
- **3-2-1 Strategy:** 3 copies, 2 distinct media/storage tiers, 1 off-site immutable (Object Lock / WORM) copy in an Indian region (e.g., `ap-south-1`).

## 4. Remaining Work Before Commercial Launch
- Configure PostgreSQL `archive_mode = on`, `archive_command`, and execute a real **recovery-to-target-time (PITR)** drill in staging.
- Store `MEDRISHI_BACKUP_KEY` in a cloud KMS/vault with automated rotation runbook.
- Automate off-site upload and alerting on backup failure.
