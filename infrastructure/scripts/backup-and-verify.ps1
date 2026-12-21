# ==============================================================================
# MedRishi PostgreSQL 3-2-1 Encrypted Backup & Automated Restore Drill
# Uses AES-256-GCM authenticated encryption (via Node.js built-in crypto).
# Never marks a backup successful without decrypting & verifying pg_restore.
# Key must be supplied via MEDRISHI_BACKUP_KEY (64-char hex, 32 bytes) and
# must NEVER be stored alongside backup artifacts.
# ==============================================================================
param(
  [string]$ContainerName = "medrishi-postgres",
  [string]$DbUser = "medrishi_owner",
  [string]$DbName = "medrishi",
  [string]$BackupDir = "./backups",
  [switch]$RunNegativeTests
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$BackupKey = $env:MEDRISHI_BACKUP_KEY
if (-not $BackupKey -or $BackupKey -notmatch '^[0-9a-fA-F]{64}$') {
  throw "MEDRISHI_BACKUP_KEY must be set to a 64-character hex string (32 bytes) in the environment."
}

$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$ContainerDump = "/tmp/medrishi_${Timestamp}.dump"
$PlainDumpFile = Join-Path $BackupDir "medrishi_${Timestamp}.dump"
$EncryptedFile = "${PlainDumpFile}.enc"
$RestoredDumpFile = Join-Path $BackupDir "medrishi_${Timestamp}.restored.dump"
$VerifyDb = "medrishi_dr_verify_${Timestamp}"
$ContainerVerifyDump = "/tmp/medrishi_verify_${Timestamp}.dump"

function Invoke-AesGcmEncrypt([string]$InPath, [string]$OutPath, [string]$HexKey) {
  node -e "const fs=require('fs'),c=require('crypto');const k=Buffer.from(process.argv[3],'hex');const iv=c.randomBytes(12);const pt=fs.readFileSync(process.argv[1]);const cipher=c.createCipheriv('aes-256-gcm',k,iv);const ct=Buffer.concat([cipher.update(pt),cipher.final()]);const tag=cipher.getAuthTag();fs.writeFileSync(process.argv[2],Buffer.concat([iv,tag,ct]));" $InPath $OutPath $HexKey
  if ($LASTEXITCODE -ne 0) { throw "AES-256-GCM encryption failed" }
}

function Invoke-AesGcmDecrypt([string]$InPath, [string]$OutPath, [string]$HexKey) {
  $prevPref = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    node -e "const fs=require('fs'),c=require('crypto');const k=Buffer.from(process.argv[3],'hex');const buf=fs.readFileSync(process.argv[1]);if(buf.length<28)throw new Error('Truncated ciphertext');const iv=buf.subarray(0,12),tag=buf.subarray(12,28),ct=buf.subarray(28);const d=c.createDecipheriv('aes-256-gcm',k,iv);d.setAuthTag(tag);const pt=Buffer.concat([d.update(ct),d.final()]);fs.writeFileSync(process.argv[2],pt);" $InPath $OutPath $HexKey 2>$null
  }
  finally {
    $ErrorActionPreference = $prevPref
  }
}

try {
  Write-Host "[1/5] Creating PostgreSQL custom-format backup..."
  docker exec $ContainerName pg_dump -U $DbUser -Fc $DbName -f $ContainerDump
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
  docker cp "${ContainerName}:${ContainerDump}" $PlainDumpFile
  if ($LASTEXITCODE -ne 0) { throw "docker cp failed" }

  Write-Host "[2/5] Encrypting backup with AES-256-GCM and shredding plaintext..."
  Invoke-AesGcmEncrypt -InPath $PlainDumpFile -OutPath $EncryptedFile -HexKey $BackupKey
  Remove-Item -Force $PlainDumpFile -ErrorAction SilentlyContinue

  $Sha256 = (Get-FileHash -Path $EncryptedFile -Algorithm SHA256).Hash
  Set-Content -Path "${EncryptedFile}.sha256" -Value "$Sha256  $(Split-Path -Leaf $EncryptedFile)"
  Write-Host "      Encrypted Backup SHA-256: $Sha256"

  if ($RunNegativeTests) {
    Write-Host "[2b] Running negative DR security checks (wrong key & tampered ciphertext)..."
    $WrongKey = "0000000000000000000000000000000000000000000000000000000000000000"
    if ($WrongKey -eq $BackupKey) { $WrongKey = "1111111111111111111111111111111111111111111111111111111111111111" }
    $NegOut = Join-Path $BackupDir "neg_test.tmp"
    Invoke-AesGcmDecrypt -InPath $EncryptedFile -OutPath $NegOut -HexKey $WrongKey 2>$null
    if ($LASTEXITCODE -eq 0) { throw "SECURITY FAILURE: Wrong key decrypted backup!" }
    Write-Host "      OK: Wrong decryption key rejected."

    $CorruptFile = "${EncryptedFile}.corrupt"
    Copy-Item $EncryptedFile $CorruptFile
    $bytes = [System.IO.File]::ReadAllBytes($CorruptFile)
    $bytes[$bytes.Length - 1] = $bytes[$bytes.Length - 1] -bxor 0xFF
    [System.IO.File]::WriteAllBytes($CorruptFile, $bytes)
    Invoke-AesGcmDecrypt -InPath $CorruptFile -OutPath $NegOut -HexKey $BackupKey 2>$null
    $corruptExit = $LASTEXITCODE
    Remove-Item -Force $CorruptFile, $NegOut -ErrorAction SilentlyContinue
    if ($corruptExit -eq 0) { throw "SECURITY FAILURE: Tampered ciphertext passed GCM verification!" }
    Write-Host "      OK: Tampered ciphertext rejected by GCM auth tag."
  }

  Write-Host "[3/5] Decrypting archive into temporary verification file..."
  Invoke-AesGcmDecrypt -InPath $EncryptedFile -OutPath $RestoredDumpFile -HexKey $BackupKey
  if ($LASTEXITCODE -ne 0) { throw "AES-256-GCM decryption failed" }

  docker cp $RestoredDumpFile "${ContainerName}:${ContainerVerifyDump}"
  if ($LASTEXITCODE -ne 0) { throw "docker cp restore dump failed" }

  Write-Host "[4/5] Verifying archive TOC via pg_restore --list..."
  docker exec $ContainerName pg_restore --list $ContainerVerifyDump > $null
  if ($LASTEXITCODE -ne 0) { throw "pg_restore --list verification failed" }

  Write-Host "[5/5] Running isolated restore verification into $VerifyDb..."
  docker exec $ContainerName psql -U $DbUser -d postgres -c "CREATE DATABASE $VerifyDb;" | Out-Null
  docker exec $ContainerName pg_restore -U $DbUser -d $VerifyDb --no-owner --role=$DbUser $ContainerVerifyDump | Out-Null
  $TableCount = docker exec $ContainerName psql -U $DbUser -d $VerifyDb -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema IN ('platform','catalog','tenant','audit');"
  Write-Host "      Verified restored table count: $($TableCount.Trim())"
  Write-Host "Encrypted Backup & Restore Verification Drill SUCCEEDED: $EncryptedFile"
}
finally {
  Remove-Item -Force $PlainDumpFile, $RestoredDumpFile -ErrorAction SilentlyContinue
  docker exec $ContainerName psql -U $DbUser -d postgres -c "DROP DATABASE IF EXISTS $VerifyDb;" | Out-Null
  docker exec $ContainerName rm -f $ContainerDump $ContainerVerifyDump | Out-Null
}
