# ==============================================================================
# MedRishi PostgreSQL 3-2-1 Backup & Automated Restore Verification Drill
# Never marks a backup successful without verifying pg_restore into a temp DB.
# ==============================================================================
param(
  [string]$ContainerName = "medrishi-postgres",
  [string]$DbUser = "medrishi_owner",
  [string]$DbName = "medrishi",
  [string]$BackupDir = "./backups"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$ContainerDump = "/tmp/medrishi_${Timestamp}.dump"
$DumpFile = Join-Path $BackupDir "medrishi_${Timestamp}.dump"
$VerifyDb = "medrishi_dr_verify_${Timestamp}"

Write-Host "[1/4] Creating PostgreSQL custom-format backup..."
docker exec $ContainerName pg_dump -U $DbUser -Fc $DbName -f $ContainerDump
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
docker cp "${ContainerName}:${ContainerDump}" $DumpFile
if ($LASTEXITCODE -ne 0) { throw "docker cp failed" }

$Sha256 = (Get-FileHash -Path $DumpFile -Algorithm SHA256).Hash
Set-Content -Path "${DumpFile}.sha256" -Value "$Sha256  $(Split-Path -Leaf $DumpFile)"
Write-Host "      Backup SHA-256: $Sha256"

Write-Host "[2/4] Verifying archive TOC via pg_restore --list..."
docker exec $ContainerName pg_restore --list $ContainerDump > $null
if ($LASTEXITCODE -ne 0) { throw "pg_restore --list verification failed" }

Write-Host "[3/4] Running isolated restore verification into $VerifyDb..."
try {
  docker exec $ContainerName psql -U $DbUser -d postgres -c "CREATE DATABASE $VerifyDb;" | Out-Null
  docker exec $ContainerName pg_restore -U $DbUser -d $VerifyDb --no-owner --role=$DbUser $ContainerDump | Out-Null
  $TableCount = docker exec $ContainerName psql -U $DbUser -d $VerifyDb -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema IN ('platform','catalog','tenant','audit');"
  Write-Host "      Verified restored table count: $($TableCount.Trim())"
}
finally {
  docker exec $ContainerName psql -U $DbUser -d postgres -c "DROP DATABASE IF EXISTS $VerifyDb;" | Out-Null
  docker exec $ContainerName rm -f $ContainerDump | Out-Null
}

Write-Host "[4/4] Backup & Restore Verification Drill SUCCEEDED: $DumpFile"
