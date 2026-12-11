# One command: starts the Java API (4001) and the website (3000) wired together.
# Queued email is sent by the API itself (embedded outbox poller) to Mailpit on localhost:1025; read it at http://localhost:8025.
$root = Split-Path $PSScriptRoot -Parent
$jdk = (Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Directory | Where-Object Name -like "jdk-17*" | Select-Object -First 1).FullName
$mvnBin = "C:\tools\apache-maven-3.9.9\bin"

foreach ($port in 3000, 4001) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}

$apiCmd = "`$env:JAVA_HOME='$jdk'; `$env:Path='$jdk\bin;$mvnBin;'+`$env:Path; `$env:PORT='4001'; `$env:DEBUG_ERRORS='1'; `$env:THROTTLE_DEFAULT_LIMIT='5000'; `$env:EMAIL_DELIVERY_MODE='embedded'; `$env:SMTP_HOST='localhost'; `$env:SMTP_PORT='1025'; Set-Location '$root\apps\api-java'; mvn spring-boot:run"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $apiCmd -WindowStyle Normal

Write-Host "Waiting for the Java API..." -ForegroundColor Cyan
$up = $false
for ($i = 0; $i -lt 90; $i++) {
  Start-Sleep -Seconds 2
  try { Invoke-RestMethod "http://localhost:4001/api/v1/health" -TimeoutSec 2 | Out-Null; $up = $true; break } catch {}
}
if (-not $up) { Write-Host "The API did not start. Look at the API window for the error." -ForegroundColor Red; exit 1 }
Write-Host "API is up on 4001." -ForegroundColor Green

$webCmd = "`$env:NEXT_PUBLIC_API_URL='/api/citisphere'; `$env:API_PROXY_TARGET='http://localhost:4001/api/v1'; Set-Location '$root\apps\web'; pnpm dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $webCmd -WindowStyle Normal
Write-Host "Website starting on http://localhost:3000 (wait ~20s). Login: harborline-logistics / priya.nair@harborline.local / CitiSphere2026!" -ForegroundColor Green
