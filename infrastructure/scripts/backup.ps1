param(
  [string]$Destination = (Join-Path $PSScriptRoot '..\..\backups'),
  [ValidateRange(1, 3650)]
  [int]$RetentionDays = 14
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$backupRoot = [System.IO.Path]::GetFullPath($Destination)
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$snapshot = Join-Path $backupRoot "citisphere-$timestamp"

function Get-Sha256([string]$Path) {
  $stream = [System.IO.File]::OpenRead($Path)
  $algorithm = [System.Security.Cryptography.SHA256]::Create()
  try { return ([System.BitConverter]::ToString($algorithm.ComputeHash($stream))).Replace('-', '').ToLowerInvariant() }
  finally { $algorithm.Dispose(); $stream.Dispose() }
}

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

  $databaseHash = Get-Sha256 $databaseFile
  $documentsHash = Get-Sha256 $documentsFile
  @{
    createdAt = (Get-Date).ToUniversalTime().ToString('o')
    database = 'database.dump'
    databaseSha256 = $databaseHash
    documents = 'documents.tar.gz'
    documentsSha256 = $documentsHash
    retentionDays = $RetentionDays
    note = 'Restore PostgreSQL and document storage from the same snapshot.'
  } | ConvertTo-Json | Set-Content (Join-Path $snapshot 'manifest.json')
  $cutoff = (Get-Date).AddDays(-$RetentionDays)
  Get-ChildItem $backupRoot -Directory -Filter 'citisphere-*' | Where-Object { $_.LastWriteTime -lt $cutoff } | Remove-Item -Recurse -Force
  Write-Host "Backup completed: $snapshot"
} catch {
  if (Test-Path $snapshot) { Remove-Item $snapshot -Recurse -Force }
  throw
} finally {
  Pop-Location
}
