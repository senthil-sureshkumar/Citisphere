# Deploy CitiSphere on the free college-project stack

This is a manual runbook only. Do not connect real employee data until the deployed environment has passed the security and tenant-isolation checks.

## 1. Verify the release locally

```powershell
cd "D:\Projects\Citisphere"
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
pnpm deploy:verify
```

Push only an intentional checkpoint commit whose CI checks pass. Never commit an environment file.

## 2. Create Supabase Free data services

1. Create one Supabase Free project in a region close to the Render API.
2. Copy the SSL-enabled session-pooler PostgreSQL connection string for `DATABASE_URL`.
3. Create a private Storage bucket for CitiSphere documents; do not allow anonymous/public reads.
4. Enable the Storage S3 connection, generate server-only S3 access keys, and copy the endpoint and region shown by Supabase.
5. Record the Free-plan limitations: 500 MB database, 1 GB file storage, no automatic backups, and pausing after one week of inactivity.

## 3. Create the Brevo Free sender

1. Create a Brevo Free account and verify the sender address or domain.
2. Publish the provider's SPF and DKIM records; add a DMARC policy when using a domain.
3. Generate an SMTP key. Store the SMTP login and key only in Render secrets.
4. Use `smtp-relay.brevo.com`, port `2525`, `SMTP_SECURE=false`. The API requires STARTTLS before credentials or message content are sent.

## 4. Create the Render Free API

1. In Render, create a Blueprint from this repository's root `render.yaml`.
2. Confirm the service is a **Free** Docker web service and no PostgreSQL, Redis or worker resource is created.
3. Add every `sync: false` value using Render's secret controls. Use `production.env.example` as the checklist.
4. Set `WEB_ORIGIN` initially to the intended Vercel HTTPS production URL.
5. For Supabase Storage set `S3_FORCE_PATH_STYLE=true` and `S3_SERVER_SIDE_ENCRYPTION=none`.
6. For email set `EMAIL_DELIVERY_MODE=embedded` and the Brevo SMTP values from step 3.
7. Deploy the API. The API container runs `prisma migrate deploy` before NestJS starts; it never runs seed data. A failed migration stops the container.
8. Verify `https://<render-service>.onrender.com/api/v1/ready` returns ready/ok.

Render Free sleeps after inactivity and can take about a minute to wake. Email outbox work is processed while the API is active; a user action that creates an email also wakes the API. This topology is appropriate for low-traffic demonstration use, not an uptime-sensitive commercial HR system.

## 5. Deploy the Vercel Hobby web application

1. Import the same personal/non-commercial repository into Vercel.
2. Keep the project root at the repository root; `vercel.json` defines the install, build and output settings.
3. Set these Production variables:

   ```text
   NEXT_PUBLIC_API_URL=/api/citisphere
   API_PROXY_TARGET=https://<render-service>.onrender.com/api/v1
   NEXT_PUBLIC_SITE_URL=https://<vercel-project>.vercel.app
   ```

4. Deploy the web project.
5. If Vercel assigned a different production hostname, update Render `WEB_ORIGIN` to that exact HTTPS origin and restart the API.
6. Confirm browser network requests use `/api/citisphere/...`, not the Render domain directly.

## 6. Production acceptance

1. Verify login/logout and that the session cookie is named `__Host-citisphere_session`, HttpOnly, Secure and SameSite=Lax.
2. Create a company through platform administration. Do not run the development seed.
3. Verify account activation, password reset, MFA verification and a security notice reach the verified recipient.
4. Verify the HR email-operations view reports SENT/FAILED state and retry behavior without exposing message secrets.
5. Upload, download and authorize a document through the private Supabase bucket.
6. Verify Employee, Department Executive, Organization Executive and HR tenant/scope isolation.
7. Verify CSV exports contain only authorized real data.
8. Record the deployed commit, provider project names and acceptance results without recording secrets.

## 7. Rollback

Redeploy the last known-good Vercel and Render commits. Database migrations are forward-applied; take a manual Supabase database export and private-bucket export before schema releases. Free tiers do not provide a production backup SLA, so recovery evidence is an operator responsibility.
