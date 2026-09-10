# CitiSphere security operations

CitiSphere uses tenant-scoped database queries, role and scope guards, opaque hashed sessions, origin checks for state-changing requests, audit records, encrypted object storage, and an email outbox with retry control. The public web application proxies API calls so the session cookie stays HTTP-only and same-origin.

## Production requirements

1. Store every secret in the deployment platform's secret manager. Never commit a production `.env` file.
2. Generate `PLATFORM_TOKEN_SECRET`, `ENGAGEMENT_ANONYMITY_SECRET`, and `METRICS_TOKEN` independently with at least 32 cryptographically random bytes.
3. Use a unique platform administrator password of at least 16 characters and require MFA on the administrator's email account.
4. Set `WEB_ORIGIN` to the exact HTTPS web origin. Separate multiple approved origins with commas; do not use wildcards.
5. Use a private PostgreSQL connection with TLS, a private Redis connection with authentication/TLS, and an S3-compatible private bucket. Block all public bucket access and enable versioning, encryption, retention, and access logging.
6. Use authenticated SMTP with TLS. Configure SPF, DKIM and DMARC for the sending domain.
7. Leave `ENABLE_API_DOCS=false` and never expose the API, database, Redis, metrics, or object store directly to the public internet. Route public traffic through the web proxy/load balancer only.
8. Back up PostgreSQL and object storage, encrypt backups, restrict restore permissions, and perform a restore drill before launch.

## Secret generation

Generate each secret separately in PowerShell:

```powershell
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
[Convert]::ToBase64String($bytes)
```

Do not reuse the output between variables. Rotate a secret immediately if it appears in a screenshot, terminal recording, issue, commit, or chat.

## Deployment gate

Before a release, run:

```powershell
corepack enable
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
docker compose config --quiet
```

Then verify login lockout, session revocation, password reset, email verification, tenant isolation, role boundaries, document upload/download, audit records, database restore, and incident contacts in the target environment.

## Incident response

If compromise is suspected, suspend affected tenants, revoke sessions, rotate credentials and signing secrets, preserve audit/application/provider logs, identify exposed records, restore only from verified backups, and follow applicable breach-notification obligations. Do not delete evidence during investigation.

Report vulnerabilities privately to the repository owner. Do not include employee information, credentials, tokens, or document contents in the report.
