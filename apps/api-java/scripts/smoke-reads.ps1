# One-command smoke test: starts the Java API, logs in, calls every module's main GET endpoint.
# -Base <url>  test an API that is already running (used by scripts/smoke-java.ps1 on a disposable database); without it the script starts its own API on 4001.
param([string]$Base = "")
$ErrorActionPreference = "Continue"
$jdk = (Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Directory | Where-Object Name -like "jdk-17*" | Select-Object -First 1).FullName
$env:JAVA_HOME = $jdk
$env:Path = "$jdk\bin;C:\tools\apache-maven-3.9.9\bin;" + $env:Path
$env:DEBUG_ERRORS = "1"
$env:THROTTLE_DEFAULT_LIMIT = "5000"
$env:PORT = "4001"
$base = if ($Base) { $Base } else { "http://localhost:4001/api/v1" }
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not $Base) {
  Get-NetTCPConnection -LocalPort 4001 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }

  Write-Host "Starting API (compiles first, ~40s)..." -ForegroundColor Cyan
  $log = Join-Path (Split-Path $PSScriptRoot -Parent) "api.log"
  $proc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c mvn -q spring-boot:run > `"$log`" 2>&1" -PassThru -WindowStyle Minimized
  $up = $false
  for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Seconds 2
    try { Invoke-RestMethod "$base/health" -TimeoutSec 2 | Out-Null; $up = $true; break } catch {}
  }
  if (-not $up) { Write-Host "API did not start. Last log lines:" -ForegroundColor Red; Get-Content $log -Tail 40; exit 1 }
  Write-Host "API is up." -ForegroundColor Green
}

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$body = '{"organizationSlug":"harborline-logistics","email":"nadia.rahman@harborline.local","password":"CitiSphere2026!"}'
Invoke-RestMethod "$base/auth/login" -Method Post -ContentType "application/json" -Body $body -WebSession $session | Out-Null

$paths = @(
 "/auth/me","/dashboard","/insights/workforce","/insights/summary","/insights/explainable","/insights/history/headcount","/insights/history/joins-exits","/insights/history/movements",
 "/workforce-plans","/workforce-plans/options","/scenarios","/people","/organization/departments","/leave/requests","/leave/balances","/leave/policies",
 "/attendance","/notifications","/audit","/search?q=a","/subscriptions/current","/subscriptions/plans","/payroll/runs","/payroll/me","/hr-operations/assets","/hr-operations/expenses","/benefits","/policies","/service-requests",
 "/talent/goals","/talent/reviews","/talent/courses","/engagement/pulses","/recruitment/jobs","/recruitment/demands","/recruitment/applications",
 "/webhooks","/attendance/shifts","/attendance/my-shift","/profile/me","/activity/me","/ready"
)
$fail = 0
foreach ($p in $paths) {
  try {
    $r = Invoke-WebRequest "$base$p" -WebSession $session -UseBasicParsing -TimeoutSec 30
    Write-Host ("{0,-4} {1}" -f $r.StatusCode, $p) -ForegroundColor Green
  } catch {
    $code = $_.Exception.Response.StatusCode.value__
    $detail = ""
    try { $s = $_.Exception.Response.GetResponseStream(); $detail = (New-Object IO.StreamReader($s)).ReadToEnd() } catch {}
    if ($code -eq 404 -or $code -eq 403) { Write-Host ("{0,-4} {1}  (route/role: {2})" -f $code, $p, $detail.Substring(0, [Math]::Min(80, $detail.Length))) -ForegroundColor Yellow }
    else { $fail++; Write-Host ("{0,-4} {1}`n     {2}" -f $code, $p, $detail) -ForegroundColor Red }
  }
}

Write-Host "`n--- Now as HR (priya.nair) ---" -ForegroundColor Cyan
$hrSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$hrBody = '{"organizationSlug":"harborline-logistics","email":"priya.nair@harborline.local","password":"CitiSphere2026!"}'
try { Invoke-RestMethod "$base/auth/login" -Method Post -ContentType "application/json" -Body $hrBody -WebSession $hrSession | Out-Null } catch { Write-Host "HR login failed: $($_.Exception.Message)" -ForegroundColor Red }
$hrPaths = @("/auth/me","/dashboard","/insights/workforce","/insights/report.csv","/insights/explainable","/workforce-plans","/scenarios","/people","/leave/requests","/payroll/runs","/payroll/me","/audit","/webhooks","/webhooks/events","/recruitment/jobs","/recruitment/demands","/recruitment/applications","/attendance/shifts","/hr-operations/assets","/hr-operations/expenses","/talent/reviews","/engagement/pulses","/notifications","/organization/departments","/benefits","/policies","/service-requests","/search?q=a")
foreach ($p in $hrPaths) {
  try {
    $r = Invoke-WebRequest "$base$p" -WebSession $hrSession -UseBasicParsing -TimeoutSec 30
    Write-Host ("{0,-4} {1}" -f $r.StatusCode, $p) -ForegroundColor Green
  } catch {
    $code = $_.Exception.Response.StatusCode.value__
    $detail = ""
    try { $st = $_.Exception.Response.GetResponseStream(); $detail = (New-Object IO.StreamReader($st)).ReadToEnd() } catch {}
    $fail++
    Write-Host ("{0,-4} {1}`n     {2}" -f $code, $p, $detail) -ForegroundColor Red
  }
}
# Shape check: the website does arithmetic on these fields; a missing one shows up as "NaN days".
Write-Host "`n--- Response shape checks ---"
$balRaw = (Invoke-WebRequest "$base/leave/balances" -WebSession $hrSession -UseBasicParsing -TimeoutSec 30).Content
$missing = @()
foreach ($n in @("entitled","used","pending","policy")) { if ($balRaw -notmatch ('"' + $n + '"\s*:')) { $missing += $n } }
if ($missing.Count -gt 0) {
  $fail++
  $preview = $balRaw.Substring(0, [Math]::Min(200, $balRaw.Length))
  Write-Host "FAIL /leave/balances is missing: $($missing -join ', ')  (response starts: $preview)" -ForegroundColor Red
} else { Write-Host "PASS /leave/balances has entitled, used, pending, policy" -ForegroundColor Green }

Write-Host "`nDone. $fail endpoint(s) returned 5xx/4xx errors. API still running on 4001 (stop with: Get-NetTCPConnection -LocalPort 4001 | % { Stop-Process -Id `$_.OwningProcess -Force })" -ForegroundColor Cyan
if ($fail -gt 0) { exit 1 }
