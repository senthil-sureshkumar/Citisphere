# CitiSphere free deployment reference

The zero-cost college-project topology is:

- Vercel Hobby for the Next.js web application (personal/non-commercial use only).
- Render Free for one NestJS API container with HTTPS and an ephemeral filesystem.
- Supabase Free for PostgreSQL and a private S3-compatible Storage bucket.
- Brevo Free for transactional SMTP over STARTTLS on port 2525.

Redis and the standalone worker are not deployed in this topology. No application code creates BullMQ jobs today. The API runs the existing durable PostgreSQL email-outbox poller when `EMAIL_DELIVERY_MODE=embedded`, so retries, failure status and HR retry controls are preserved without a continuously running paid worker. Render may sleep after inactivity; an API request wakes it and the outbox drains while the service is active.

## Production rules

- Never run `prisma db seed` against staging or production. The seed already refuses `NODE_ENV=production`.
- Apply only committed migrations with `pnpm db:deploy` or `prisma migrate deploy`.
- Keep every credential in provider environment-variable/secret controls. Do not create a deployed `.env` file.
- Use `STORAGE_DRIVER=s3`. Render's local filesystem is ephemeral and must never hold employee documents.
- Keep the Supabase Storage bucket private. The API stores opaque tenant-prefixed keys and authorizes downloads before returning a short-lived signed URL.
- Set `S3_SERVER_SIDE_ENCRYPTION=none` for Supabase because its S3 compatibility layer rejects the SSE request header. This does not make the bucket public; encryption is provider-managed.
- Set the session cookie name to `__Host-citisphere_session`. Production cookies are HttpOnly, Secure, SameSite=Lax, path `/`, and have no Domain attribute.
- `WEB_ORIGIN` must contain only the exact HTTPS Vercel origin(s). The API rejects non-HTTPS production origins.

## API

Render reads [render.yaml](../../render.yaml) and builds `infrastructure/Dockerfile.api`. The free-compatible container command runs `prisma migrate deploy && node dist/src/main.js`, so a migration failure stops startup without relying on Render's paid pre-deploy command feature. Render then checks `/api/v1/ready`. Populate every `sync: false` value from `production.env.example` in the Render secret dashboard.

The embedded email transport remains SMTP-provider agnostic. For Brevo Free use:

```text
EMAIL_DELIVERY_MODE=embedded
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=2525
SMTP_SECURE=false
SMTP_USER=<Brevo SMTP login>
SMTP_PASSWORD=<Brevo SMTP key>
SMTP_FROM=CitiSphere <no-reply@verified-sender-domain>
```

Port 2525 upgrades with STARTTLS. Production startup fails if any required SMTP credential is absent. The application logs only the outbox ID, template name and delivery result; it does not log credentials, message bodies, reset links or verification codes.

## Web

Vercel builds from the repository root using [vercel.json](../../vercel.json). Configure:

```text
NEXT_PUBLIC_API_URL=/api/citisphere
API_PROXY_TARGET=https://<render-service>.onrender.com/api/v1
NEXT_PUBLIC_SITE_URL=https://<vercel-project>.vercel.app
```

The browser calls the first-party `/api/citisphere` rewrite, keeping secure session cookies on the web origin. `API_PROXY_TARGET` and all API secrets are server-side variables; only `NEXT_PUBLIC_*` values are exposed to the browser.

## Verification

Run from a clean checkout before any deployment:

```powershell
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
pnpm deploy:verify
```

To validate a completed environment file without deploying:

```powershell
pnpm deploy:verify -- -EnvironmentFile production.env
```

After deployment, manually verify readiness, login/logout, activation, password reset, MFA email, document upload/download, tenant isolation and CSV exports. Free services have no uptime or backup SLA; export PostgreSQL and private documents before demonstrations and important reviews.

## Local development

Local Docker development is unchanged. PostgreSQL, Redis and Mailpit still start through `docker compose up -d`; the standalone worker uses Mailpit and may use BullMQ only when `BULLMQ_ENABLED=true`. Local document storage remains filesystem-backed.
