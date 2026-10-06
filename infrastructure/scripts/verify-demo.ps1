param(
  [switch]$SkipBuild,
  [switch]$Detailed,
  [string]$Password = 'CitiSphere2026!'
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

function Invoke-Checked([string]$Label, [scriptblock]$Action) {
  Write-Host "`n==> $Label" -ForegroundColor Cyan
  & $Action
  if ($LASTEXITCODE -ne 0) { throw "$Label failed with exit code $LASTEXITCODE." }
}

function Wait-JsonHealth([string]$Label, [string]$Uri, [string]$ExpectedStatus) {
  $lastError = $null
  for ($attempt = 1; $attempt -le 30; $attempt++) {
    try {
      $response = Invoke-RestMethod $Uri -TimeoutSec 5
      if ($response.status -eq $ExpectedStatus) {
        Write-Host "$Label is ready." -ForegroundColor Green
        return
      }
      $lastError = "Unexpected status '$($response.status)'"
    } catch {
      $lastError = $_.Exception.Message
    }
    if ($attempt -lt 30) { Start-Sleep -Seconds 2 }
  }
  throw "$Label did not become ready at $Uri. Last error: $lastError"
}

function Assert-DockerEngine {
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = 'SilentlyContinue'
  docker info --format '{{.ServerVersion}}' *> $null
  $dockerExitCode = $LASTEXITCODE
  $ErrorActionPreference = $previousPreference
  if ($dockerExitCode -eq 0) { return }
  throw @'
Docker Desktop is installed but its Linux engine is not running.
Open Docker Desktop from the Start menu, approve the Windows prompt if shown,
wait until it says "Engine running", and run `pnpm demo:verify` again.
'@
}

Push-Location $repositoryRoot
try {
  Assert-DockerEngine
  Invoke-Checked 'Compose configuration' { docker compose config --quiet }
  if ($SkipBuild) {
    Invoke-Checked 'Start CitiSphere services' { docker compose --profile application up -d }
  } else {
    Invoke-Checked 'Build and start CitiSphere services' { docker compose --profile application up -d --build }
  }

  Wait-JsonHealth 'API' 'http://localhost:4000/api/v1/ready' 'ready'
  Wait-JsonHealth 'Web application' 'http://localhost:3000/api/health' 'ok'

  $uatArguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'infrastructure/scripts/uat.ps1', '-Password', $Password)
  if ($Detailed) { $uatArguments += '-Detailed' }
  Invoke-Checked 'Employee, HR and Executive route acceptance' { powershell @uatArguments }

  Write-Host "`nCitiSphere demonstration stack is ready." -ForegroundColor Green
  Write-Host 'Application: http://localhost:3000'
  Write-Host 'Email inbox: http://localhost:8025'
  Write-Host 'API readiness: http://localhost:4000/api/v1/ready'
  Write-Host 'Company code: northstar-labs'
  Write-Host 'Employee: olivia@northstar.local'
  Write-Host 'HR: maya@northstar.local'
  Write-Host 'Executive: aaron@northstar.local'
} finally {
  Pop-Location
}
