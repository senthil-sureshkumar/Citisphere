# Deploy CitiSphere alpha step by step

This runbook deploys the web application on Vercel and the API/worker plus PostgreSQL and Redis on Railway. Use a separate staging project first. Pricing and payment services are not part of this alpha.

## 1. Verify locally

1. Install Node.js 22.18+, pnpm 11, Git and Docker Desktop.
2. Open PowerShell in the repository:

   ```powershell
   cd "D:\Projects\Citisphere"
   ```

3. Start and verify the local stack:

   ```powershell
   docker compose up -d --build
   $env:CITISPHERE_UAT_PASSWORD = 'CitiSphere2026!'
   pnpm release:verify
   ```

4. Do not continue unless the command ends with `CitiSphere release verification passed`.

## 2. Push the verified commit

```powershell
git status
git add .
git commit -m "Prepare CitiSphere alpha release"
git push origin main
```

Confirm **CitiSphere CI** and **CitiSphere Security** complete in GitHub Actions. Protect `main` and require these checks before merging.

## 3. Create staging dependencies

In a new Railway staging project:

1. Add PostgreSQL.
2. Add Redis.
3. Prepare an S3-compatible bucket dedicated to staging. Enable server-side encryption, block public access and add a lifecycle/retention policy.
4. Prepare a transactional SMTP staging sender. Verify the sender domain and configure SPF, DKIM and DMARC.
5. Generate three different secrets locally; never paste the command output into chat or Git:

   ```powershell
   -join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | ForEach-Object {[char]$_})
   ```

   Generate a separate value for `PLATFORM_TOKEN_SECRET`, `ENGAGEMENT_ANONYMITY_SECRET`, and `METRICS_TOKEN`.

## 4. Deploy the Railway API

1. Choose **New service → GitHub repo** and select the CitiSphere repository.
2. Keep the repository root as the source root because the Docker build needs workspace files.
3. In service settings, select Dockerfile `infrastructure/Dockerfile.api`.
4. Set the pre-deploy command:

   ```text
   ./node_modules/.bin/prisma migrate deploy
   ```

5. Keep the image’s default start command: `node dist/src/main.js`.
6. Add these variables using Railway’s secret/variable interface:

   ```text
   NODE_ENV=production
   DATABASE_URL=<Railway PostgreSQL connection value>
   WEB_ORIGIN=https://your-staging-web-domain
   SESSION_COOKIE_NAME=citisphere_session
   SESSION_TTL_DAYS=7
   PLATFORM_ADMIN_EMAIL=<operator email>
   PLATFORM_ADMIN_PASSWORD=<unique password of at least 16 characters>
   PLATFORM_TOKEN_SECRET=<48-character secret>
   ENGAGEMENT_ANONYMITY_SECRET=<different 48-character secret>
   METRICS_TOKEN=<different 48-character secret>
   STORAGE_DRIVER=s3
   S3_BUCKET=<bucket>
   S3_REGION=<region>
   S3_ENDPOINT=<provider endpoint when required>
   S3_FORCE_PATH_STYLE=false
   S3_ACCESS_KEY_ID=<secret>
   S3_SECRET_ACCESS_KEY=<secret>
   S3_SERVER_SIDE_ENCRYPTION=AES256
   APP_VERSION=0.2.0-alpha.1
   APP_COMMIT=<Git commit SHA>
   APP_RELEASE_CHANNEL=alpha
   ```

7. Set the Railway health-check path to `/api/v1/ready`.
8. Generate an HTTPS domain.
9. Open `<API domain>/api/v1/ready`; continue only when PostgreSQL reports `ok`.
10. Never run `prisma db seed` in staging or production.

## 5. Deploy the Railway worker

1. Add a second GitHub service from the same repository.
2. Use Dockerfile `infrastructure/Dockerfile.worker`.
3. Do not expose a public domain.
4. Add:

   ```text
   NODE_ENV=production
   DATABASE_URL=<same PostgreSQL value>
   REDIS_URL=<Railway Redis value>
   SMTP_HOST=<provider host>
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=<secret>
   SMTP_PASSWORD=<secret>
   SMTP_FROM=CitiSphere <no-reply@your-domain>
   ```

5. Deploy and confirm logs contain `email.provider.ready` and no repeated failure event.

## 6. Deploy the Vercel web application

1. Import the same GitHub repository into Vercel.
2. Leave the project root at the repository root.
3. Select **Next.js** as the framework preset.
4. Set the install command:

   ```text
   pnpm install --frozen-lockfile
   ```

5. Set the build command:

   ```text
   pnpm --filter @citisphere/web build
   ```

6. Set the output directory to `apps/web/.next`.
7. Add these variables to Preview and Production separately:

   ```text
   NEXT_PUBLIC_API_URL=/api/citisphere
   API_PROXY_TARGET=https://your-railway-api-domain/api/v1
   NEXT_PUBLIC_SITE_URL=https://your-vercel-domain
   ```

8. Deploy, then update Railway `WEB_ORIGIN` to the exact Vercel HTTPS origin and redeploy the API.
9. Open `<web domain>/api/health` and confirm `status: ok`.
10. Test login through the web domain. The browser must call `/api/citisphere/...`, not the Railway domain directly.

## 7. Monitoring and backups

1. Configure the monitoring provider to scrape `<API domain>/api/v1/metrics` with `Authorization: Bearer <METRICS_TOKEN>`.
2. Alert on readiness failure, server-error rate, worker restarts, database storage, queue delay and failed email count.
3. Enable automated PostgreSQL snapshots and object-storage versioning/lifecycle rules at the provider.
4. Export one staging snapshot to restricted off-site storage.
5. Perform an isolated restore drill and attach its output to the release record.
6. Locally, the optional monitoring profile is:

   ```powershell
   docker compose --profile monitoring up -d
   ```

   Prometheus is at `http://localhost:9090`; Grafana is at `http://localhost:3001`.

## 8. Staging acceptance and promotion

1. Run `pnpm load:test -- --url=https://your-api-domain/api/v1/ready`.
2. Complete every scenario and signature in `docs/UAT.md`.
3. Resolve all blocker and high-severity findings.
4. Complete `docs/PRIVACY_REVIEW.md` and review `docs/THREAT_MODEL.md`.
5. Obtain an independent penetration test before real production data.
6. Create a protected Git tag only after approval:

   ```powershell
   git tag v0.2.0-alpha.1
   git push origin v0.2.0-alpha.1
   ```

7. The tag runs the alpha release gate and builds all three container images without publishing them.
8. Repeat the deployment using separate production databases, buckets, SMTP credentials, domains and secrets. Never reuse staging secrets.

## Rollback

1. Stop new traffic or place the web application in maintenance mode.
2. Redeploy the last known-good commit in Vercel, Railway API and Railway worker.
3. If the release changed data incompatibly, restore the paired PostgreSQL and document snapshot taken immediately before deployment.
4. Check `/api/v1/ready`, log in with a low-privilege test account, verify a document download, and then restore traffic.
5. Record the request IDs, commit, timeline, impact and corrective action.
