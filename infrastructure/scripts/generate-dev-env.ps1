# Generates a local .env file from .env.example with cryptographically random dev secrets.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$envPath = Join-Path $root ".env"
if (Test-Path $envPath) {
    Write-Host ".env already exists at $envPath - leaving untouched."
    exit 0
}

function New-HexSecret([int]$bytes = 32) {
    $buf = New-Object byte[] $bytes
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($buf)
    return ([System.BitConverter]::ToString($buf) -replace '-', '').ToLowerInvariant()
}

$ownerPass = New-HexSecret 16
$appPass = New-HexSecret 16
$redisPass = New-HexSecret 16
$pAccess = New-HexSecret 32
$pRefresh = New-HexSecret 32
$tAccess = New-HexSecret 32
$tRefresh = New-HexSecret 32
$fieldKey = New-HexSecret 32

$content = @"
NODE_ENV=development
APP_PORT=4000
WEB_PORT=3000

DATABASE_OWNER_URL=postgresql://medrishi_owner:${ownerPass}@127.0.0.1:5432/medrishi?schema=public
DATABASE_URL=postgresql://medrishi_app:${appPass}@127.0.0.1:5432/medrishi?schema=public

POSTGRES_DB=medrishi
POSTGRES_USER=medrishi_owner
POSTGRES_PASSWORD=${ownerPass}
POSTGRES_APP_USER=medrishi_app
POSTGRES_APP_PASSWORD=${appPass}

REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=${redisPass}
REDIS_URL=redis://:${redisPass}@localhost:6379

PLATFORM_JWT_ACCESS_SECRET=${pAccess}
PLATFORM_JWT_REFRESH_SECRET=${pRefresh}
TENANT_JWT_ACCESS_SECRET=${tAccess}
TENANT_JWT_REFRESH_SECRET=${tRefresh}
JWT_ACCESS_TTL_SECONDS=900
JWT_REFRESH_TTL_SECONDS=604800

FIELD_ENCRYPTION_KEY=${fieldKey}

CORS_ALLOWED_ORIGINS=http://localhost:3000
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1

AUTH_MAX_FAILED_ATTEMPTS=5
AUTH_LOCKOUT_MINUTES=15
RATE_LIMIT_TTL_SECONDS=60
RATE_LIMIT_MAX_REQUESTS=120
"@

Set-Content -Path $envPath -Value $content -Encoding UTF8
Write-Host "Generated fresh local .env with cryptographic secrets at $envPath"
