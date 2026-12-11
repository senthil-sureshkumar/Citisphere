# Runs the read and write smoke tests against the Java API on a DISPOSABLE database, so the demo data is never touched.
# Starts a throwaway PostgreSQL (port 55433), migrates and seeds it, starts the Java API on port 4101, runs both smoke
# scripts against it, then stops and removes everything. Needs Docker Desktop. Takes about 3 minutes.
#   pnpm smoke:java
$ErrorActionPreference = "Continue"
$root = Split-Path $PSScriptRoot -Parent
$jdk = (Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Directory | Where-Object Name -like "jdk-17*" | Select-Object -First 1).FullName
$env:JAVA_HOME = $jdk
$env:Path = "$jdk\bin;C:\tools\apache-maven-3.9.9\bin;" + $env:Path
$container = "citisphere-smoke-pg"
$apiPort = 4101
$base = "http://localhost:$apiPort/api/v1"
$apiLog = Join-Path $root "api-smoke.log"
$proc = $null
$code = 1

function Cleanup {
  if ($script:proc -and -not $script:proc.HasExited) { Stop-Process -Id $script:proc.Id -Force -ErrorAction SilentlyContinue }
  docker stop $container *> $null
}

docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "Docker Desktop is not running. Start it and run again." -ForegroundColor Red; exit 1 }

try {
  docker rm -f $container *> $null
  Write-Host "Starting disposable PostgreSQL on 55433..." -ForegroundColor Cyan
  docker run -d --rm --name $container -e POSTGRES_PASSWORD=smoke -e POSTGRES_USER=smoke -e POSTGRES_DB=smoke_test -p 127.0.0.1:55433:5432 --tmpfs /var/lib/postgresql/data postgres:17-alpine | Out-Null
  $ready = $false
  for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Seconds 1; docker exec $container pg_isready -U smoke -d smoke_test *> $null; if ($LASTEXITCODE -eq 0) { $ready = $true; break } }
  if (-not $ready) { throw "PostgreSQL did not become ready." }

  Write-Host "Applying migrations and the fictional seed..." -ForegroundColor Cyan
  $env:DATABASE_URL = "postgresql://smoke:smoke@127.0.0.1:55433/smoke_test"
  Push-Location "$root\apps\api"
  foreach ($step in @("exec prisma migrate deploy", "exec prisma db seed")) {
    $out = cmd /c "pnpm $step 2>&1"
    if ($LASTEXITCODE -ne 0) { $out | Select-Object -Last 25; Pop-Location; throw "pnpm $step failed." }
  }
  Pop-Location

  Write-Host "Building the Java API jar..." -ForegroundColor Cyan
  Push-Location "$root\apps\api-java"; cmd /c "mvn -q package -DskipTests 2>&1"; $built = $LASTEXITCODE; Pop-Location
  if ($built -ne 0) { throw "Maven build failed." }

  Write-Host "Starting the Java API on $apiPort (disposable database)..." -ForegroundColor Cyan
  $env:DB_URL = "jdbc:postgresql://127.0.0.1:55433/smoke_test?stringtype=unspecified"
  $env:DB_USER = "smoke"
  $env:DB_PASSWORD = "smoke"
  $env:PORT = "$apiPort"
  $env:DEBUG_ERRORS = "1"
  $env:THROTTLE_DEFAULT_LIMIT = "5000"
  $proc = Start-Process -FilePath "$jdk\bin\java.exe" -ArgumentList "-jar", "target\citisphere-core-0.1.0-SNAPSHOT.jar" -WorkingDirectory "$root\apps\api-java" -PassThru -WindowStyle Hidden -RedirectStandardOutput $apiLog -RedirectStandardError "$apiLog.err"
  $up = $false
  for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Seconds 2; try { Invoke-RestMethod "$base/health" -TimeoutSec 2 | Out-Null; $up = $true; break } catch {} }
  if (-not $up) { Get-Content $apiLog -Tail 30 -ErrorAction SilentlyContinue; throw "The API did not start (log: $apiLog)." }

  Write-Host "`n===== Read smoke test =====" -ForegroundColor Cyan
  powershell -ExecutionPolicy Bypass -File "$root\apps\api-java\scripts\smoke-reads.ps1" -Base $base
  $reads = $LASTEXITCODE
  Write-Host "`n===== Write smoke test =====" -ForegroundColor Cyan
  powershell -ExecutionPolicy Bypass -File "$root\apps\api-java\scripts\smoke-writes.ps1" -Base $base
  $writes = $LASTEXITCODE
  $code = if ($reads -eq 0 -and $writes -eq 0) { 0 } else { 1 }
  Write-Host ("`nReads: {0}   Writes: {1}" -f $(if ($reads -eq 0) { "PASS" } else { "FAIL" }), $(if ($writes -eq 0) { "PASS" } else { "FAIL" })) -ForegroundColor $(if ($code -eq 0) { "Green" } else { "Red" })
}
catch { Write-Host $_.Exception.Message -ForegroundColor Red; $code = 1 }
finally { Cleanup }
exit $code
