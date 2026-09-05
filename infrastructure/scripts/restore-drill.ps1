param(
  [string]$Snapshot = '',
  [switch]$KeepDrillDatabase
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

function Get-Sha256([string]$Path) {
  $stream = [System.IO.File]::OpenRead($Path)
  $algorithm = [System.Security.Cryptography.SHA256]::Create()
  try { return ([System.BitConverter]::ToString($algorithm.ComputeHash($stream))).Replace('-', '').ToLowerInvariant() }
  finally { $algorithm.Dispose(); $stream.Dispose() }
}

Push-Location $repositoryRoot
try {
  if (-not $Snapshot) {
    $latest = Get-ChildItem (Join-Path $repositoryRoot 'backups') -Directory -ErrorAction SilentlyContinue |
      Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'manifest.json') -PathType Leaf } |
      Sort-Object LastWriteTime -Descending |
      Select-Object -First 1
    if (-not $latest) { throw 'No local backup exists. Run pnpm backup first.' }
    $Snapshot = $latest.FullName
  }
  $snapshotRoot = (Resolve-Path $Snapshot).Path
  $databaseFile = Join-Path $snapshotRoot 'database.dump'
  $manifestFile = Join-Path $snapshotRoot 'manifest.json'
  if (-not (Test-Path $databaseFile -PathType Leaf)) { throw "Missing database.dump in $snapshotRoot" }
  if (-not (Test-Path $manifestFile -PathType Leaf)) { throw "Missing manifest.json in $snapshotRoot" }
  $manifest = Get-Content $manifestFile -Raw | ConvertFrom-Json
  if ($manifest.databaseSha256) {
    $actualHash = Get-Sha256 $databaseFile
    if ($actualHash -ne $manifest.databaseSha256) { throw 'The database backup checksum does not match its manifest.' }
  }

  $postgresContainer = (& docker compose ps -q postgres).Trim()
  if (-not $postgresContainer) { throw 'The PostgreSQL container is not running.' }
  $databaseUser = (& docker compose exec -T postgres printenv POSTGRES_USER).Trim()
  if (-not $databaseUser) { throw 'The PostgreSQL container does not expose POSTGRES_USER.' }
  $drillDatabase = "citisphere_restore_drill_$PID"
  $containerDump = "/tmp/$drillDatabase.dump"

  docker compose exec -T postgres createdb -U $databaseUser $drillDatabase
  if ($LASTEXITCODE -ne 0) { throw 'Could not create the isolated restore-drill database.' }
  docker cp $databaseFile "${postgresContainer}:$containerDump"
  if ($LASTEXITCODE -ne 0) { throw 'Could not copy the backup into the PostgreSQL container.' }
  docker compose exec -T postgres pg_restore -U $databaseUser -d $drillDatabase --no-owner --no-privileges $containerDump
  if ($LASTEXITCODE -ne 0) { throw 'The backup could not be restored into the isolated database.' }

  $modelCount = (& docker compose exec -T postgres psql -U $databaseUser -d $drillDatabase -Atc "SELECT COUNT(*) FROM pg_catalog.pg_tables WHERE schemaname = 'public';").Trim()
  if ($LASTEXITCODE -ne 0 -or [int]$modelCount -lt 10) { throw "Restore validation found an unexpected table count: $modelCount" }
  Write-Host "Restore drill passed: $modelCount public tables restored in isolated database $drillDatabase."
} finally {
  if ($postgresContainer -and $containerDump) { docker compose exec -T postgres rm -f $containerDump 2>$null | Out-Null }
  if ($postgresContainer -and $databaseUser -and $drillDatabase -and -not $KeepDrillDatabase) {
    docker compose exec -T postgres dropdb -U $databaseUser --if-exists $drillDatabase 2>$null | Out-Null
  }
  Pop-Location
}
