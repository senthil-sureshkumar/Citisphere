param(
  [switch]$SkipDocker,
  [switch]$SkipLoad,
  [switch]$SkipUat
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Push-Location $repositoryRoot
try {
  $previousCi = $env:CI
  $env:CI = 'true'
  pnpm install --frozen-lockfile
  if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
  if ($null -eq $previousCi) { Remove-Item Env:CI -ErrorAction SilentlyContinue } else { $env:CI = $previousCi }
  pnpm lint
  if ($LASTEXITCODE -ne 0) { throw 'Lint failed.' }
  pnpm typecheck
  if ($LASTEXITCODE -ne 0) { throw 'Type checking failed.' }
  pnpm test
  if ($LASTEXITCODE -ne 0) { throw 'Tests failed.' }
  pnpm build
  if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }
  docker compose config --quiet
  if ($LASTEXITCODE -ne 0) { throw 'Compose validation failed.' }

  if (-not $SkipDocker) {
    docker compose up -d --build
    if ($LASTEXITCODE -ne 0) { throw 'Compose startup failed.' }
    $ready = Invoke-RestMethod 'http://localhost:4000/api/v1/ready'
    $web = Invoke-RestMethod 'http://localhost:3000/api/health'
    if ($ready.status -ne 'ready' -or $web.status -ne 'ok') { throw 'Runtime health verification failed.' }
    pnpm backup
    if ($LASTEXITCODE -ne 0) { throw 'Backup verification failed.' }
    pnpm restore:drill
    if ($LASTEXITCODE -ne 0) { throw 'Restore drill failed.' }
    if (-not $SkipLoad) { pnpm load:test; if ($LASTEXITCODE -ne 0) { throw 'Load thresholds failed.' } }
    if (-not $SkipUat) { pnpm uat; if ($LASTEXITCODE -ne 0) { throw 'Role acceptance smoke tests failed.' } }
  }
  Write-Host 'CitiSphere alpha verification passed.'
} finally {
  Pop-Location
}
