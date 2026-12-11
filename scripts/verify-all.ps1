# One command that runs every automated check against the Java API, in order, and prints one summary.
#   pnpm verify:all            everything (about 10 minutes; Docker Desktop must be running)
#   pnpm verify:all -SkipVisual   skip the screenshot comparison
# The full output is written to verify-all.log in the repository root.
param([switch]$SkipVisual)
$ErrorActionPreference = "Continue"
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root "verify-all.log"
Set-Content -Path $log -Value "CitiSphere verify-all, started $(Get-Date -Format s)"
$jdk = (Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Directory | Where-Object Name -like "jdk-17*" | Select-Object -First 1).FullName
$env:JAVA_HOME = $jdk
$env:Path = "$jdk\bin;C:\tools\apache-maven-3.9.9\bin;" + $env:Path
$results = [ordered]@{}

function Step([string]$name, [scriptblock]$run) {
  Write-Host "`n===== $name =====" -ForegroundColor Cyan
  Add-Content -Path $log -Value "`n===== $name ====="
  $global:LASTEXITCODE = 0
  & $run 2>&1 | Tee-Object -FilePath $log -Append | Out-Host
  $ok = ($global:LASTEXITCODE -eq 0)
  $results[$name] = $ok
  Write-Host ("{0}: {1}" -f $name, $(if ($ok) { "PASS" } else { "FAIL" })) -ForegroundColor $(if ($ok) { "Green" } else { "Red" })
}

function Stop-JavaApi {
  Get-NetTCPConnection -LocalPort 4001 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}


function Ensure-Docker {
  docker info *> $null
  if ($LASTEXITCODE -eq 0) { return $true }
  $exe = "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  if (Test-Path $exe) {
    Write-Host "Docker is not running. Starting Docker Desktop and waiting up to 3 minutes..." -ForegroundColor Yellow
    Start-Process $exe
    for ($i = 0; $i -lt 36; $i++) {
      Start-Sleep -Seconds 5
      docker info *> $null
      if ($LASTEXITCODE -eq 0) { return $true }
    }
  }
  return $false
}
$dockerOk = Ensure-Docker
if (-not $dockerOk) { Write-Host "Docker Desktop is not available, so steps 2, 3 and 4 will fail. Open Docker Desktop and run again." -ForegroundColor Red }

Step "1. Java unit tests and architecture rules" { Push-Location "$root\apps\api-java"; cmd /c "mvn -q verify 2>&1"; Pop-Location }
Stop-JavaApi
Step "2. Smoke tests on a disposable database (reads, then writes)" { if (-not $dockerOk) { cmd /c "exit 1"; return }; powershell -ExecutionPolicy Bypass -File "$root\scripts\smoke-java.ps1" }
Step "3. Browser suite on Java (25 tests)" { if (-not $dockerOk) { cmd /c "exit 1"; return }; powershell -ExecutionPolicy Bypass -File "$root\scripts\e2e-java.ps1" }
if (-not $SkipVisual) {
  Step "4. Screenshot comparison (56 screens)" { if (-not $dockerOk) { cmd /c "exit 1"; return }; powershell -ExecutionPolicy Bypass -File "$root\scripts\e2e-java.ps1" -Visual }
}

Write-Host "`n===== SUMMARY =====" -ForegroundColor Cyan
$failed = 0
foreach ($k in $results.Keys) {
  $line = "{0,-6} {1}" -f $(if ($results[$k]) { "PASS" } else { "FAIL" }), $k
  Write-Host $line -ForegroundColor $(if ($results[$k]) { "Green" } else { "Red" })
  Add-Content -Path $log -Value $line
  if (-not $results[$k]) { $failed++ }
}
Write-Host "`nFull log: $log" -ForegroundColor Cyan
if ($failed) { Write-Host "$failed step(s) failed." -ForegroundColor Red; exit 1 }
Write-Host "All steps passed." -ForegroundColor Green
