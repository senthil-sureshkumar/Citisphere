param(
  [switch]$SkipDocker,
  [switch]$SkipLoad,
  [switch]$SkipUat,
  [switch]$RequireGovernance,
  [string]$GovernanceEvidence = 'docs/launch-approval.json'
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

function Invoke-Checked([string]$Label, [scriptblock]$Action) {
  Write-Host "`n==> $Label" -ForegroundColor Cyan
  & $Action
  if ($LASTEXITCODE -ne 0) { throw "$Label failed with exit code $LASTEXITCODE." }
}

function Wait-JsonHealth(
  [string]$Label,
  [string]$Uri,
  [string]$ExpectedStatus,
  [int]$MaximumAttempts = 30
) {
  $lastError = $null
  for ($attempt = 1; $attempt -le $MaximumAttempts; $attempt++) {
    try {
      $response = Invoke-RestMethod $Uri -TimeoutSec 5
      if ($response.status -eq $ExpectedStatus) {
        Write-Host "$Label is ready after attempt $attempt."
        return $response
      }
      $lastError = "Unexpected status '$($response.status)'"
    } catch {
      $lastError = $_.Exception.Message
    }
    if ($attempt -lt $MaximumAttempts) { Start-Sleep -Seconds 2 }
  }
  throw "$Label did not become ready at $Uri after $MaximumAttempts attempts. Last error: $lastError"
}

function Assert-Governance([string]$EvidencePath) {
  if (-not (Test-Path -LiteralPath $EvidencePath)) { throw "Launch governance evidence is missing. Copy docs/launch-approval.template.json to $EvidencePath and obtain real approvals." }
  $evidence = Get-Content -LiteralPath $EvidencePath -Raw | ConvertFrom-Json
  $required = @('productOwner','securityOwner','privacyOwner','employeeUat','hrUat','executiveUat','penetrationTest','restoreDrill','incidentExercise')
  foreach ($key in $required) {
    $record = $evidence.$key
    if (-not $record -or $record.status -ne 'APPROVED' -or -not $record.owner -or -not $record.date -or -not $record.evidence) {
      throw "Governance approval '$key' is incomplete. Status, owner, date and evidence are required."
    }
  }
}

Push-Location $repositoryRoot
try {
  $env:CI = 'true'
  Invoke-Checked 'Frozen dependency installation' { corepack pnpm install --frozen-lockfile }
  Invoke-Checked 'Lint' { corepack pnpm lint }
  Invoke-Checked 'Type checking' { corepack pnpm typecheck }
  Invoke-Checked 'Automated tests' { corepack pnpm test }
  Invoke-Checked 'Production build' { corepack pnpm build }
  Invoke-Checked 'Production dependency audit' { corepack pnpm audit --prod --audit-level high }
  Invoke-Checked 'Git whitespace validation' { git -c "safe.directory=$repositoryRoot" diff --check }
  if (-not $SkipDocker) { Invoke-Checked 'Local Compose validation' { docker compose config --quiet } }

  $trackedSecrets = git -c "safe.directory=$repositoryRoot" ls-files '.env' '.env.*'
  if ($trackedSecrets | Where-Object { $_ -ne '.env.example' }) { throw 'A non-template environment file is tracked by Git.' }
  if ((Get-Content compose.production.yml -Raw) -match 'prisma\s+db\s+seed') { throw 'Production Compose must never seed data.' }

  if (-not $SkipDocker) {
    Invoke-Checked 'Container build and startup' { docker compose up -d --build }
    Wait-JsonHealth 'API' 'http://localhost:4000/api/v1/ready' 'ready' | Out-Null
    Wait-JsonHealth 'Web application' 'http://localhost:3000/api/health' 'ok' | Out-Null
    Invoke-Checked 'Backup creation' { corepack pnpm backup }
    Invoke-Checked 'Restore drill' { corepack pnpm restore:drill }
    if (-not $SkipLoad) { Invoke-Checked 'Load thresholds' { corepack pnpm load:test } }
    if (-not $SkipUat) { Invoke-Checked 'Role acceptance smoke tests' { corepack pnpm uat } }
  }

  if ($RequireGovernance) { Assert-Governance (Join-Path $repositoryRoot $GovernanceEvidence) }
  Write-Host "`nCitiSphere release verification passed." -ForegroundColor Green
} finally {
  Pop-Location
}
