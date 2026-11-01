param([string]$EnvFile = '.env.compose.local', [switch]$Build)
$ErrorActionPreference = 'Stop'
$deployRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location -LiteralPath $deployRoot
if (-not (Test-Path -LiteralPath $EnvFile)) { throw 'Configure .env.compose.local using .env.compose.example first.' }
$deployValues = @{}
foreach ($deployLine in Get-Content -LiteralPath $EnvFile) {
    if ($deployLine -match '^([A-Z_]+)=(.*)$') { $deployValues[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'") }
}
foreach ($deployKey in @('POSTGRES_PASSWORD','SESSION_SECRET','ADMIN_BRIDGE_SECRET','AUTH_ALLOWED_ORIGINS')) {
    if (-not $deployValues[$deployKey]) { throw "Configure $deployKey before deployment." }
}
foreach ($deployKey in @('SESSION_SECRET','ADMIN_BRIDGE_SECRET')) {
    if ($deployValues[$deployKey].Length -lt 32) { throw "$deployKey must be at least 32 characters." }
}
& docker compose --env-file $EnvFile -f compose.yaml config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Compose configuration is invalid.' }
$deployVolume = if ($deployValues.POSTGRES_DATA_VOLUME) { $deployValues.POSTGRES_DATA_VOLUME } else { 'ghestiroo_admin_postgres_data' }
& docker volume inspect $deployVolume 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    if ($deployValues.ADMIN_BOOTSTRAP_PASSWORD.Length -lt 14) { throw 'A new database needs ADMIN_BOOTSTRAP_PASSWORD of at least 14 characters.' }
    & docker volume create $deployVolume | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Cannot create the PostgreSQL data volume.' }
}
if ($Build) {
    & docker compose --env-file $EnvFile -f compose.yaml build
    if ($LASTEXITCODE -ne 0) { throw 'Build failed; existing services were not replaced.' }
}
# Stop writers before the backup and legacy profile import. Volumes stay intact.
& docker compose --env-file $EnvFile -f compose.yaml stop public-delivery ghestiroo_dev admin-api
if ($LASTEXITCODE -ne 0) { throw 'Cannot stop application writers; deployment stopped before migration.' }
# Back up the existing database before migrations or replacing containers.
$deployDbContainer = & docker compose --env-file $EnvFile -f compose.yaml ps -q db
if ($deployDbContainer) {
    $deployStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $deployBackupDir = Join-Path $deployRoot 'data/backups'
    New-Item -ItemType Directory -Path $deployBackupDir -Force | Out-Null
    $deployDbUser = if ($deployValues.POSTGRES_USER) { $deployValues.POSTGRES_USER } else { 'ghestiroo' }
    $deployDbName = if ($deployValues.POSTGRES_DB) { $deployValues.POSTGRES_DB } else { 'ghestiroo' }
    $deployDump = "/tmp/ghestiroo-$deployStamp.dump"
    & docker exec $deployDbContainer pg_dump -U $deployDbUser -d $deployDbName -Fc -f $deployDump
    if ($LASTEXITCODE -ne 0) { throw 'Database backup failed; deployment stopped.' }
    & docker cp "${deployDbContainer}:$deployDump" (Join-Path $deployBackupDir "database-$deployStamp.dump")
    if ($LASTEXITCODE -ne 0) { throw 'Cannot save the database backup; deployment stopped.' }
    Write-Host "Database backup saved in data/backups/database-$deployStamp.dump"
}
& docker compose --env-file $EnvFile -f compose.yaml up -d --wait --wait-timeout 120
if ($LASTEXITCODE -ne 0) { throw 'A service is not ready. Inspect docker compose logs before using the deployment.' }
& docker compose --env-file $EnvFile -f compose.yaml ps
