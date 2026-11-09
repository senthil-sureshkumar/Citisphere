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

$render = Require-File 'render.yaml'
$apiDockerfile = Require-File 'infrastructure/Dockerfile.api'
$vercel = Require-File 'vercel.json' | ConvertFrom-Json
$productionTemplate = Require-File 'production.env.example'

if ($render -notmatch 'runtime:\s+docker' -or $render -notmatch 'plan:\s+free') { throw 'Render must use a free Docker web service.' }
if ($render -notmatch 'Dockerfile\.api' -or $render -notmatch '/api/v1/ready') { throw 'Render must use the API Dockerfile and readiness endpoint.' }
if ($render -match 'preDeployCommand') { throw 'Render Free must not rely on the paid pre-deploy command feature.' }
if ($apiDockerfile -notmatch 'prisma\s+migrate\s+deploy\s+&&\s+exec\s+node\s+dist/src/main\.js') { throw 'The API container must apply committed migrations successfully before starting NestJS.' }
if ($render -match 'prisma\s+db\s+seed') { throw 'Render configuration must not seed production data.' }
if ($render -notmatch 'EMAIL_DELIVERY_MODE[\s\S]+embedded') { throw 'Render must use embedded durable email delivery on the single free API service.' }
if ($render -notmatch 'SMTP_PORT[\s\S]+2525') { throw 'Render SMTP must use the free-tier-compatible port 2525.' }
if ($render -notmatch 'SESSION_COOKIE_NAME[\s\S]+__Host-citisphere_session') { throw 'Render must use the hardened __Host- session cookie name.' }
if ($vercel.framework -ne 'nextjs' -or $vercel.outputDirectory -ne 'apps/web/.next') { throw 'Vercel must build the Next.js workspace from the repository root.' }
if ($productionTemplate -notmatch 'NEXT_PUBLIC_API_URL=/api/citisphere') { throw 'The web application must use the first-party API proxy path.' }
if ($productionTemplate -match 'API_PROXY_TARGET=http://') { throw 'The production API proxy target must not use insecure HTTP.' }
if ($productionTemplate -match 'API_PROXY_TARGET=https://localhost') { throw 'The production API proxy target must not use localhost.' }

$trackedSecrets = git -c "safe.directory=$repositoryRoot" -C $repositoryRoot ls-files '.env' '.env.*'
if ($trackedSecrets | Where-Object { $_ -ne '.env.example' }) { throw 'A non-template environment file is tracked by Git.' }

if ($EnvironmentFile) {
  $resolvedEnvironment = (Resolve-Path -LiteralPath $EnvironmentFile).Path
  $environment = Read-Environment $resolvedEnvironment
  $required = @('DATABASE_URL','WEB_ORIGIN','PLATFORM_ADMIN_EMAIL','PLATFORM_ADMIN_PASSWORD','PLATFORM_TOKEN_SECRET','ENGAGEMENT_ANONYMITY_SECRET','METRICS_TOKEN','S3_BUCKET','S3_REGION','S3_ENDPOINT','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY','EMAIL_DELIVERY_MODE','SMTP_HOST','SMTP_PORT','SMTP_SECURE','SMTP_USER','SMTP_PASSWORD','SMTP_FROM','API_PROXY_TARGET','NEXT_PUBLIC_SITE_URL')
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
  if ($environment['EMAIL_DELIVERY_MODE'] -ne 'embedded') { throw 'EMAIL_DELIVERY_MODE must be embedded for the free single-service deployment.' }
  if ($environment['SMTP_PORT'] -ne '2525' -or $environment['SMTP_SECURE'] -ne 'false') { throw 'Brevo on Render Free must use STARTTLS configuration on port 2525.' }
  if ($environment['NEXT_PUBLIC_API_URL'] -ne '/api/citisphere') { throw 'NEXT_PUBLIC_API_URL must remain /api/citisphere.' }
}

Write-Host 'CitiSphere deployment configuration verification passed.' -ForegroundColor Green
