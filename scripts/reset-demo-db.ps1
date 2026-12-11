# Resets the LOCAL demo database (docker compose postgres, db "citisphere") to a fresh seeded state.
# Removes all test leftovers (SMOKE data, QA employees). Local only; asks for confirmation.
param([switch]$Yes)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not $Yes) {
  $answer = Read-Host "This DROPS every table in the local demo database 'citisphere' and re-seeds it. Type YES to continue"
  if ($answer -ne "YES") { Write-Host "Cancelled."; exit 1 }
}
$sql = @"
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
"@
# Prisma talks to the same database the apps use (DATABASE_URL, localhost:5432).
$sql | pnpm --dir apps/api exec prisma db execute --stdin
if ($LASTEXITCODE -ne 0) { Write-Host "Reset failed." -ForegroundColor Red; exit 1 }
pnpm db:setup
if ($LASTEXITCODE -ne 0) { Write-Host "db:setup failed." -ForegroundColor Red; exit 1 }
Write-Host "Demo database reset. Start the stack again with: pnpm dev:java" -ForegroundColor Green
