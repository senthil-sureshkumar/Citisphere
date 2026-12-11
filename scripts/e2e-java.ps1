# Runs the Playwright browser suite against the JAVA API on a disposable database (never the demo database).
# Needs Docker Desktop running and Google Chrome installed.
#   -Visual           run only the screenshot comparison (apps/web/e2e/visual.spec.ts)
#   -UpdateBaseline   with -Visual: save screenshots only for screens that have none yet
#   -ReplaceBaseline  with -Visual: replace every saved screenshot with the current look
#   -ImportantAudit   measure which !important declarations change anything (writes apps/web/e2e/.audit/important-audit.json)
param([switch]$Visual, [switch]$UpdateBaseline, [switch]$ReplaceBaseline, [switch]$ImportantAudit)
$root = Split-Path $PSScriptRoot -Parent
$jdk = (Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Directory | Where-Object Name -like "jdk-17*" | Select-Object -First 1).FullName
$env:JAVA_HOME = $jdk
$env:Path = "$jdk\bin;C:\tools\apache-maven-3.9.9\bin;" + $env:Path

# A running "next dev" (for example from dev-java.ps1) blocks Playwright's own web server, so stop anything on the dev and test ports first.
foreach ($port in 3000, 3100, 4001, 4100) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}

docker rm -f citisphere-audit-pg 2>$null | Out-Null
Write-Host "Starting disposable PostgreSQL on 55432..." -ForegroundColor Cyan
docker run -d --rm --name citisphere-audit-pg -e POSTGRES_PASSWORD=audit -e POSTGRES_USER=audit -e POSTGRES_DB=audit -p 127.0.0.1:55432:5432 --tmpfs /var/lib/postgresql/data postgres:17-alpine | Out-Null
for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Seconds 1; docker exec citisphere-audit-pg pg_isready -U audit -d audit 2>$null | Out-Null; if ($LASTEXITCODE -eq 0) { break } }

Write-Host "Building the Java API jar..." -ForegroundColor Cyan
Push-Location "$root\apps\api-java"; mvn -q package -DskipTests; $built = $LASTEXITCODE; Pop-Location
if ($built -ne 0) { Write-Host "Build failed." -ForegroundColor Red; docker stop citisphere-audit-pg | Out-Null; exit 1 }

$env:E2E_DATABASE_URL = "postgresql://audit:audit@127.0.0.1:55432/audit"
$env:E2E_API = "java"
Write-Host "Running browser tests against Java..." -ForegroundColor Cyan
$e2eArgs = @()
if ($Visual) { $env:E2E_VISUAL = "1"; $e2eArgs += "visual.spec.ts"; if ($ReplaceBaseline) { $e2eArgs += "--update-snapshots" } elseif ($UpdateBaseline) { $e2eArgs += "--update-snapshots=missing" } }
if ($ImportantAudit) { $env:E2E_AUDIT = "1"; $e2eArgs = @("important-audit.spec.ts") }
Push-Location $root; pnpm --filter "@citisphere/web" test:e2e @e2eArgs; $code = $LASTEXITCODE; Pop-Location
docker stop citisphere-audit-pg | Out-Null
exit $code
