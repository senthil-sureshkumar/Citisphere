param(
  [string]$Destination = (Join-Path $PSScriptRoot '..\..\backups')
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$backupRoot = [System.IO.Path]::GetFullPath($Destination)
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$snapshot = Join-Path $backupRoot "citisphere-$timestamp"

New-Item -ItemType Directory -Path $snapshot -Force | Out-Null
Push-Location $repositoryRoot
try {
  $postgresContainer = (& docker compose ps -q postgres).Trim()
  $apiContainer = (& docker compose ps -q api).Trim()
  if (-not $postgresContainer) { throw 'The PostgreSQL container is not running.' }
  if (-not $apiContainer) { throw 'The API container is not running.' }

  $databaseFile = Join-Path $snapshot 'database.dump'
  docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/citisphere-database.dump'
  if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL backup failed.' }
  docker cp "${postgresContainer}:/tmp/citisphere-database.dump" $databaseFile
  if ($LASTEXITCODE -ne 0) { throw 'Could not copy the PostgreSQL backup from the container.' }
  docker compose exec -T postgres rm -f /tmp/citisphere-database.dump

  $documentsFile = Join-Path $snapshot 'documents.tar.gz'
  docker compose exec -T api tar -C /app/storage -czf /tmp/citisphere-documents.tar.gz .
  if ($LASTEXITCODE -ne 0) { throw 'Document backup failed.' }
  docker cp "${apiContainer}:/tmp/citisphere-documents.tar.gz" $documentsFile
  if ($LASTEXITCODE -ne 0) { throw 'Could not copy the document backup from the container.' }
  docker compose exec -T api rm -f /tmp/citisphere-documents.tar.gz

  @{
    createdAt = (Get-Date).ToUniversalTime().ToString('o')
    database = 'database.dump'
    documents = 'documents.tar.gz'
    note = 'Restore PostgreSQL and document storage from the same snapshot.'
  } | ConvertTo-Json | Set-Content (Join-Path $snapshot 'manifest.json')
  Write-Host "Backup completed: $snapshot"
} finally {
  Pop-Location
}
