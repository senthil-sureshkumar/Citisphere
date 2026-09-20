# CitiSphere alpha deployment reference

For a complete beginner-friendly deployment sequence, use `docs/DEPLOY_ALPHA_STEP_BY_STEP.md`. This file is the concise engineering reference.

CitiSphere is deployed as three application services plus PostgreSQL and Redis. Do not run the development seed in production. The seed command also refuses to run when `NODE_ENV=production` and has no production override.

## API service

Build with `infrastructure/Dockerfile.api`. Run `prisma migrate deploy` before starting `node dist/src/main.js`.

Required secrets and configuration:

- `NODE_ENV=production`
- `DATABASE_URL`
- `WEB_ORIGIN` — the exact HTTPS web origin; use commas only when intentionally allowing more than one origin
- `SESSION_COOKIE_NAME=citisphere_session`
- `SESSION_TTL_DAYS=7`
- `PLATFORM_ADMIN_EMAIL`
- `PLATFORM_ADMIN_PASSWORD` — a unique long password stored only in the host secret manager
- `PLATFORM_TOKEN_SECRET` — at least 32 random characters
- `ENGAGEMENT_ANONYMITY_SECRET` — a different secret of at least 32 random characters, used only to pseudonymize pulse respondents
- `METRICS_TOKEN` — another independent secret of at least 32 random characters used as the bearer token for `/api/v1/metrics`
- `STORAGE_DRIVER=s3` — required for production document storage
- `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
- `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE` when using an S3-compatible provider
- `S3_SERVER_SIDE_ENCRYPTION=AES256`, or `aws:kms` with `S3_KMS_KEY_ID`

`STORAGE_DRIVER=local` with `STORAGE_ROOT=/data/documents` is supported for local Docker development only. Production startup intentionally fails when local document storage is selected so uploaded employee records cannot be lost with an ephemeral container.

The Railway API service can use `infrastructure/railway.api.toml`. Add managed PostgreSQL and Redis services, give both the API and worker the private `DATABASE_URL`, and give the worker the private `REDIS_URL`. Use S3-compatible storage in production rather than an ephemeral service volume.

The API exposes two deliberately small public probes:

- `/api/v1/health` confirms that the process is alive.
- `/api/v1/ready` confirms that the API can query PostgreSQL and is ready to receive traffic.
- `/api/v1/metrics` exposes low-cardinality Prometheus operational metrics and requires `Authorization: Bearer <METRICS_TOKEN>` in production.

Configure the load balancer and container orchestrator to use the readiness endpoint. Every API response also includes an `X-Request-ID` header so an individual failed request can be correlated across proxy and application logs. Set `APP_VERSION` and `APP_COMMIT` from the release pipeline to identify the running build.

## Worker service

Build with `infrastructure/Dockerfile.worker`. It uses the same `DATABASE_URL`, plus:

- `REDIS_URL`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE`
- `SMTP_USER`
- `SMTP_PASSWORD`
- `SMTP_FROM`

The worker sends account activation, password-reset, sign-in verification and security-notice messages from the durable email outbox. Configure these values from a transactional SMTP provider and verify its sending domain. Production worker startup intentionally fails without `SMTP_HOST` and `SMTP_FROM`; development leaves mail queued when SMTP is absent. Failed deliveries use exponential backoff and authorized HR operators can inspect and retry them from **HR Operations**.

For a production rollout, use a dedicated sender such as `CitiSphere <no-reply@your-domain.com>`, publish the provider's SPF and DKIM records, configure DMARC, and keep SMTP credentials only in the deployment secret store. Never add them to `.env.example` or Git.

## Account security

Users can enable email-based sign-in verification from **My Space → Security**. Password login then creates a single-use, six-digit code valid for ten minutes. Five invalid password attempts lock the account for fifteen minutes, active sessions can be revoked, and password changes disconnect other devices.

## Web service

The browser should call the API through the web origin so secure session cookies remain first-party.

Set these during the Next.js build:

- `NEXT_PUBLIC_API_URL=/api/citisphere`
- `API_PROXY_TARGET=https://your-api-host.example/api/v1`

On Vercel, import the repository as a monorepo project, use the repository root, build with `pnpm --filter @citisphere/web build`, and set the output directory to `apps/web/.next`. Add both variables above before deploying.

## Staging rollout order

Do not point the public frontend at an unverified API. Promote in this order:

1. In Railway, create managed PostgreSQL and Redis services plus separate API and worker services from the same commit. Use `infrastructure/railway.api.toml` for the API and `infrastructure/railway.worker.toml` for the worker.
2. Give the API and worker Railway's private `DATABASE_URL`; give the worker its private `REDIS_URL`. Keep all application secrets scoped only to the services that use them.
3. Configure an S3-compatible bucket. For Cloudflare R2, set `STORAGE_DRIVER=s3`, `S3_ENDPOINT` to the account R2 endpoint, `S3_REGION=auto`, `S3_FORCE_PATH_STYLE=true`, and provide a restricted bucket access key. Do not make employee documents public.
4. Configure the transactional SMTP values on the worker. Publish the provider-generated DKIM records and SPF include at the sender domain, then add a DMARC policy. Wait for the provider to report the domain as verified before testing delivery.
5. Deploy the API and confirm both `/api/v1/health` and `/api/v1/ready`. Confirm the worker stays running and can claim an email outbox job.
6. Create a staging company through platform administration. Activate its owner from a real received email, sign in, download the CSV template, upload employees using valid department codes, preview the rows, import them, and activate one imported employee.
7. Verify duplicate-email, duplicate-employee-number, invalid-department-code, wrong-role, suspended-company and cross-company-access rejection paths. Verify a document upload and download through object storage.
8. Run `pnpm release:verify` from a machine with Docker Desktop running. Record any required governance evidence separately; a failed or skipped step is not a passed release.
9. Only after staging passes, deploy the Vercel web project with `NEXT_PUBLIC_API_URL=/api/citisphere` and `API_PROXY_TARGET=https://<verified-railway-api>/api/v1`. Add the exact Vercel HTTPS origin to the API `WEB_ORIGIN`, redeploy the API, and perform login/logout and invitation checks through the Vercel URL.

Railway, SMTP, DNS, object-storage and Vercel credentials are external operator inputs. They must be created in the provider dashboards and saved in provider secret stores; they are never committed to this repository.

## Release verification

Before promoting a release:

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

After deployment, verify `/api/v1/health`, account activation, password recovery, file upload/download, payroll role separation, tenant suspension, and logout. Back up PostgreSQL and the document volume together.

## Local backup and restore

With the Compose stack running, create a paired database and document snapshot from the repository root:

```powershell
pnpm backup
```

Snapshots are written beneath the ignored `backups` directory. Keep all three files in a snapshot folder together. Copy production snapshots to encrypted, access-controlled off-site storage and apply a tested retention policy.

Restoring replaces the current database and document storage. Stop user traffic, verify the snapshot path, and run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File infrastructure/scripts/restore.ps1 -Snapshot "D:\path\to\citisphere-YYYYMMDD-HHMMSS" -ConfirmRestore
```

After every restore, recreate the API and worker, check `/api/v1/ready`, sign in with a non-privileged test account, and verify one document download. A backup is not production-ready until a restore drill has succeeded.

## Continuous integration

`.github/workflows/ci.yml` verifies every pull request and every push to `main`. Protect `main` in GitHub and require the **CitiSphere CI / verify** check before merge. Deployment should only consume a commit that passed this workflow; use a separate staging environment before production promotion.

`.github/workflows/security.yml` adds dependency auditing, CodeQL, secret scanning and Trivy filesystem scanning. `.github/workflows/alpha-release.yml` repeats verification and builds every application container for an approved alpha tag without publishing any image or deploying externally.
