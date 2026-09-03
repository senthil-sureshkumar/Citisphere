# CitiSphere production deployment

CitiSphere is deployed as three application services plus PostgreSQL and Redis. Do not run the development seed in production.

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
- `STORAGE_ROOT=/data/documents` — mount a persistent encrypted volume at this path

The Railway API service can use `infrastructure/railway.api.toml`. Attach PostgreSQL and a persistent document volume before the first deployment.

## Worker service

Build with `infrastructure/Dockerfile.worker`. It uses the same `DATABASE_URL`, plus:

- `REDIS_URL`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE`
- `SMTP_USER`
- `SMTP_PASSWORD`
- `SMTP_FROM`

The worker sends account activation and password-reset messages from the durable email outbox. Without SMTP settings, messages remain queued rather than being discarded.

## Web service

The browser should call the API through the web origin so secure session cookies remain first-party.

Set these during the Next.js build:

- `NEXT_PUBLIC_API_URL=/api/citisphere`
- `API_PROXY_TARGET=https://your-api-host.example/api/v1`

On Vercel, import the repository as a monorepo project, use the repository root, build with `pnpm --filter @citisphere/web build`, and set the output directory to `apps/web/.next`. Add both variables above before deploying.

## Release verification

Before promoting a release:

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

After deployment, verify `/api/v1/health`, account activation, password recovery, file upload/download, payroll role separation, tenant suspension, and logout. Back up PostgreSQL and the document volume together.
