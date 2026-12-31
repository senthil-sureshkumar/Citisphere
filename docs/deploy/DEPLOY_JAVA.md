# Deploying CitiSphere with the Java API

Status: a runbook, not a record of a deployment. Nothing here has been run against a hosted environment. Do not connect real employee data until every step in section 6 has passed.

This replaces the NestJS steps in `DEPLOY_ALPHA_STEP_BY_STEP.md` and `DEPLOYMENT.md`, which still describe `infrastructure/Dockerfile.api`, `prisma migrate deploy` and `node dist/src/main.js`.

## 0. Blockers to settle first

1. **The database schema still lives in Prisma.** The Java API maps tables with `ddl-auto: none` and applies no migrations itself. The 31 migrations are in `apps/api/prisma/migrations`. Deleting `apps/api` would delete the only schema source. Before retiring it, move `apps/api/prisma` to a package that stays (for example `packages/database`), or baseline the schema into Flyway. Until then, migrations run from your machine (section 3).
2. **Cookie name.** The Java default is `citisphere_session`. The old production setting `__Host-citisphere_session` needs Secure, path `/` and no Domain. Keep the default with `SECURE_COOKIE=true` until the `__Host-` rules have been checked against the Java cookie code.
3. **Platform token secret for decoy challenges.** `DecoyChallenges` reads the Spring property `citisphere.platform-token-secret`, not `PLATFORM_TOKEN_SECRET`. Check that the environment variable reaches it (set `CITISPHERE_PLATFORM_TOKEN_SECRET` too), or login decoys will use a random per-restart value.
4. **Memory.** Spring Boot on a 512 MB free instance is tight. The Dockerfile now sets `-XX:MaxRAMPercentage=70 -XX:+UseSerialGC`. Watch the first boot; cold start is slow, so keep the health-check grace period generous.

## 1. Topology (free tier)

| Part               | Service             | Notes                                          |
| ------------------ | ------------------- | ---------------------------------------------- |
| Web (Next.js)      | Vercel Hobby        | non-commercial use only                        |
| API (Java 17)      | Render Free, Docker | `apps/api-java/Dockerfile`, sleeps when idle   |
| Database and files | Supabase Free       | PostgreSQL plus a private S3-compatible bucket |
| Email              | Brevo Free          | SMTP on port 2525                              |

Payments: none. The pricing section sends an access request only. A real checkout (Razorpay or Stripe) is a separate, paid-account decision that needs your approval.

## 2. Environment variables (Java API)

Names the Java code reads, checked in source on 2026-12-18:

| Variable                                                                                      | Value                                                                                                                                             |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                                                    | `production` (turns on the production-only checks)                                                                                                |
| `PORT`                                                                                        | leave unset (default 4000); Render injects its own                                                                                                |
| `DB_URL`                                                                                      | JDBC form: `jdbc:postgresql://<pooler-host>:5432/postgres?sslmode=require&stringtype=unspecified`                                                 |
| `DB_USER`, `DB_PASSWORD`                                                                      | Supabase pooler user (usually `postgres.<project-ref>`) and password                                                                              |
| `WEB_ORIGIN`                                                                                  | exact HTTPS Vercel origin, no trailing slash                                                                                                      |
| `SECURE_COOKIE`                                                                               | `true`. Required: it also switches on the Origin check that blocks cross-site state-changing requests (CSRF). With it off, that check is skipped. |
| `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_PASSWORD`                                             | your operator login                                                                                                                               |
| `PLATFORM_TOKEN_SECRET`                                                                       | 32 or more random characters (startup fails below that)                                                                                           |
| `ENGAGEMENT_ANONYMITY_SECRET`                                                                 | long random value                                                                                                                                 |
| `METRICS_TOKEN`                                                                               | random value protecting `/metrics`                                                                                                                |
| `EMAIL_DELIVERY_MODE`                                                                         | `embedded`                                                                                                                                        |
| `SMTP_HOST`, `SMTP_PORT=2525`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Brevo values                                                                                                                                      |
| `STORAGE_DRIVER`                                                                              | `s3` (the app refuses `local` in production)                                                                                                      |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`           | Supabase Storage S3 values                                                                                                                        |
| `S3_FORCE_PATH_STYLE`                                                                         | `true` for Supabase                                                                                                                               |
| `S3_SERVER_SIDE_ENCRYPTION`                                                                   | `none` for Supabase                                                                                                                               |

Generate secrets with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. Put them only in the provider's secret settings. Never commit a `.env`.

## 3. Create the database

1. Create the Supabase project and a private bucket. Enable the S3 connection and create server-only keys.
2. From your machine, point Prisma at the Supabase **direct or session** connection and apply the committed migrations only:
   ```powershell
   $env:DATABASE_URL = "postgresql://...supabase...?sslmode=require"
   pnpm --dir apps/api exec prisma migrate deploy
   ```
3. Never run the seed against this database. Create the first organisation through the platform operator console.

## 4. Deploy the API

1. In Render create a Web Service from the repo: runtime Docker, Dockerfile `apps/api-java/Dockerfile`, Docker context `apps/api-java`.
2. Health check path: `/api/v1/ready`.
3. Add every variable from section 2 as a secret. Deploy.
4. Open `https://<service>.onrender.com/api/v1/ready`. Expect a success response before moving on.

## 5. Deploy the web app

1. Import the repo into Vercel, root directory `apps/web`.
2. Set `NEXT_PUBLIC_SITE_URL` to the final HTTPS URL, `NEXT_PUBLIC_API_URL=/api/citisphere` and `API_PROXY_TARGET=https://<service>.onrender.com/api/v1`.
3. Deploy, then put the exact Vercel origin into the API's `WEB_ORIGIN` and redeploy the API.

## 6. Checks before any real data

Run locally first:

```powershell
pnpm verify:all
```

Then on the hosted copy:

- [ ] `/api/v1/ready` returns success, and `/api/v1/metrics` is refused without `METRICS_TOKEN`.
- [ ] Platform operator login works; create one test organisation and its HR administrator.
- [ ] Activate that invitation from the real email (confirms SMTP).
- [ ] Sign in, see the cookie marked Secure and HttpOnly, sign out.
- [ ] Wrong password five times locks the account.
- [ ] Forgot password sends a code by email and the reset completes.
- [ ] Upload a document, download it, confirm the bucket is private (direct URL is refused).
- [ ] Two organisations cannot see each other's people (run the access-matrix checks in `PRODUCT_ACCESS_MATRIX.md`).
- [ ] Executive workspace shows payroll totals but never individual pay.
- [ ] Request access from the landing page (pricing, Yearly, Professional) arrives in the operator console with the billing preference in the message.

S3 against a real bucket, the MFA email and webhook delivery have never been verified; items above are how you verify them.

## 7. Rollback

Render keeps previous deploys: redeploy the last good one. The database has no automatic rollback, so take a Supabase backup before every `migrate deploy`.
