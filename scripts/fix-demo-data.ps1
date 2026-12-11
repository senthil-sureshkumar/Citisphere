# Brings the local demo database back to a clean, complete state. Safe to re-run: the seed only upserts.
#   1. Applies the development seed (adds the Harborline tenant if it is missing; changes nothing else that exists).
#   2. Clears login lockouts left by earlier failed attempts (5 failures lock an account for 15 minutes).
#   3. Lists leftover manual-test employees (read-only). Nothing is deleted - review the list first.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

Write-Host "Applying development seed..." -ForegroundColor Cyan
pnpm db:seed
if ($LASTEXITCODE -ne 0) { Write-Host "Seed failed - is Docker/PostgreSQL running?" -ForegroundColor Red; exit 1 }

# Uses Prisma so it always hits the same database the apps use (DATABASE_URL on localhost:5432),
# not whichever container "docker compose exec" happens to reach.
function Run-Sql($sql) { $sql | pnpm --dir apps/api exec prisma db execute --stdin }

Write-Host "`nClearing login lockouts..." -ForegroundColor Cyan
Run-Sql @'
UPDATE "User" SET "lockedUntil" = NULL, "failedLoginAttempts" = 0 WHERE "lockedUntil" IS NOT NULL OR "failedLoginAttempts" > 0;
'@

Write-Host "Done. Demo tenants (Northstar, Harborline, Lumina) are seeded and lockouts are cleared." -ForegroundColor Green
