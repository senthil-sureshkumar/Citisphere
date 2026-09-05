param(
  [Parameter(Mandatory = $true)]
  [string]$Snapshot,
  [switch]$ConfirmRestore
)

$ErrorActionPreference = 'Stop'
if (-not $ConfirmRestore) { throw 'Restore replaces the current CitiSphere database and documents. Re-run with -ConfirmRestore after verifying the snapshot.' }

$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$snapshotRoot = (Resolve-Path $Snapshot).Path
$databaseFile = Join-Path $snapshotRoot 'database.dump'
$documentsFile = Join-Path $snapshotRoot 'documents.tar.gz'
if (-not (Test-Path $databaseFile -PathType Leaf)) { throw "Missing database.dump in $snapshotRoot" }
if (-not (Test-Path $documentsFile -PathType Leaf)) { throw "Missing documents.tar.gz in $snapshotRoot" }

Push-Location $repositoryRoot
try {
  $postgresContainer = (& docker compose ps -q postgres).Trim()
  $apiContainer = (& docker compose ps -q api).Trim()
  if (-not $postgresContainer) { throw 'The PostgreSQL container is not running.' }
  if (-not $apiContainer) { throw 'The API container is not running.' }

  docker cp $databaseFile "${postgresContainer}:/tmp/citisphere-database.dump"
  if ($LASTEXITCODE -ne 0) { throw 'Could not copy the PostgreSQL backup into the container.' }
  docker compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges /tmp/citisphere-database.dump'
  if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL restore failed.' }
  docker compose exec -T postgres rm -f /tmp/citisphere-database.dump

  docker cp $documentsFile "${apiContainer}:/tmp/citisphere-documents.tar.gz"
  if ($LASTEXITCODE -ne 0) { throw 'Could not copy the document backup into the container.' }
  docker compose exec -T api sh -c 'find /app/storage -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +'
  if ($LASTEXITCODE -ne 0) { throw 'Could not prepare document storage for restore.' }
  docker compose exec -T api tar -C /app/storage -xzf /tmp/citisphere-documents.tar.gz
  if ($LASTEXITCODE -ne 0) { throw 'Document restore failed.' }
  docker compose exec -T api rm -f /tmp/citisphere-documents.tar.gz
  Write-Host "Restore completed from: $snapshotRoot"
} finally {
  Pop-Location
}
