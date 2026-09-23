param(
  [string]$EnvironmentFile = ''
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

function Require-File([string]$RelativePath) {
  $path = Join-Path $repositoryRoot $RelativePath
  if (-not (Test-Path -LiteralPath $path)) { throw "Required deployment file is missing: $RelativePath" }
  return (Get-Content -LiteralPath $path -Raw)
}

function Read-Environment([string]$Path) {
  $values = @{}
  foreach ($line in Get-Content -LiteralPath $Path) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#') -or -not $trimmed.Contains('=')) { continue }
    $name, $value = $trimmed.Split('=', 2)
    $values[$name.Trim()] = $value.Trim()
  }
  return $values
}

$apiRailway = Require-File 'infrastructure/railway.api.toml'
$workerRailway = Require-File 'infrastructure/railway.worker.toml'
$vercel = Require-File 'vercel.json' | ConvertFrom-Json
$productionTemplate = Require-File 'production.env.example'

if ($apiRailway -notmatch 'Dockerfile\.api' -or $apiRailway -notmatch '/api/v1/ready') { throw 'Railway API configuration must use the API Dockerfile and readiness endpoint.' }
if ($apiRailway -match 'prisma\s+db\s+seed') { throw 'Railway API configuration must not seed production data.' }
if ($workerRailway -notmatch 'Dockerfile\.worker') { throw 'Railway worker configuration must use the worker Dockerfile.' }
if ($vercel.framework -ne 'nextjs' -or $vercel.outputDirectory -ne 'apps/web/.next') { throw 'Vercel must build the Next.js workspace from the repository root.' }
if ($productionTemplate -notmatch 'NEXT_PUBLIC_API_URL=/api/citisphere') { throw 'The web application must use the first-party API proxy path.' }

$trackedSecrets = git -c "safe.directory=$repositoryRoot" -C $repositoryRoot ls-files '.env' '.env.*'
if ($trackedSecrets | Where-Object { $_ -ne '.env.example' }) { throw 'A non-template environment file is tracked by Git.' }

if ($EnvironmentFile) {
  $resolvedEnvironment = (Resolve-Path -LiteralPath $EnvironmentFile).Path
  $environment = Read-Environment $resolvedEnvironment
  $required = @('DATABASE_URL','WEB_ORIGIN','PLATFORM_ADMIN_EMAIL','PLATFORM_ADMIN_PASSWORD','PLATFORM_TOKEN_SECRET','ENGAGEMENT_ANONYMITY_SECRET','METRICS_TOKEN','S3_BUCKET','S3_REGION','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY','REDIS_URL','SMTP_HOST','SMTP_USER','SMTP_PASSWORD','SMTP_FROM','API_PROXY_TARGET','NEXT_PUBLIC_SITE_URL')
  foreach ($name in $required) {
    $value = [string]$environment[$name]
    if (-not $value -or $value -match 'YOUR_|GENERATE_|PRIVATE_|PASSWORD@') { throw "$name is missing or still contains a placeholder." }
  }
  foreach ($name in @('PLATFORM_TOKEN_SECRET','ENGAGEMENT_ANONYMITY_SECRET','METRICS_TOKEN')) {
    if (([string]$environment[$name]).Length -lt 32) { throw "$name must contain at least 32 characters." }
  }
  foreach ($name in @('WEB_ORIGIN','API_PROXY_TARGET','NEXT_PUBLIC_SITE_URL')) {
    if ([string]$environment[$name] -notmatch '^https://') { throw "$name must use HTTPS." }
  }
  if ($environment['STORAGE_DRIVER'] -ne 's3') { throw 'STORAGE_DRIVER must be s3 for deployment.' }
  if ($environment['NEXT_PUBLIC_API_URL'] -ne '/api/citisphere') { throw 'NEXT_PUBLIC_API_URL must remain /api/citisphere.' }
}

Write-Host 'CitiSphere deployment configuration verification passed.' -ForegroundColor Green
