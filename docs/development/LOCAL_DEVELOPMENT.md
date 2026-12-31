# Run CitiSphere locally

The recommended developer setup runs PostgreSQL, Redis and Mailpit in Docker, then runs the API, web application and worker from source in one terminal.

## Requirements

Install the following before continuing:

- Docker Desktop with Docker Compose
- Git
- Node.js 22.18 or newer
- pnpm 11 through Corepack

Check the installations in PowerShell:

```powershell
docker --version
docker compose version
git --version
node --version
corepack enable
pnpm --version
```

## First start

1. Open Docker Desktop and wait until the engine reports that it is running.
2. Open PowerShell and enter the project directory:

   ```powershell
   cd "D:\Projects\Citisphere"
   ```

3. Install dependencies and start the infrastructure services:

   ```powershell
   pnpm install
   docker compose up -d
   ```

4. Generate Prisma, apply committed migrations and seed fictional development data:

   ```powershell
   pnpm db:setup
   ```

5. Start the API, web application and worker:

   ```powershell
   pnpm dev
   ```

6. In another PowerShell window, confirm the infrastructure containers:

   ```powershell
   docker compose ps
   ```

   PostgreSQL and Redis should show `healthy`; Mailpit should show `Up`. The `pnpm dev` terminal reports API, web and worker readiness.

7. Open the local services:

   - CitiSphere: `http://localhost:3000`
   - API readiness: `http://localhost:4000/api/v1/ready`
   - API documentation: `http://localhost:4000/api/docs`
   - Mailpit inbox: `http://localhost:8025`

## Local accounts

Use company code `northstar-labs` and password `CitiSphere2026!`.

| Workspace            | Email                    |
| -------------------- | ------------------------ |
| Employee             | `olivia@northstar.local` |
| HR                   | `maya@northstar.local`   |
| Department executive | `aaron@northstar.local`  |

The accounts and organization are fictional and must not be copied into production.

## Verify the alpha build

Run the complete automated gate while Docker is available:

```powershell
$env:CITISPHERE_UAT_PASSWORD = 'CitiSphere2026!'
pnpm release:verify
Remove-Item Env:CITISPHERE_UAT_PASSWORD
```

The command checks dependencies, lint, types, tests, production builds, container health, backup creation, isolated restore, load thresholds and role-based acceptance routes.

## Daily commands

Start existing containers without rebuilding:

```powershell
docker compose up -d
```

Then start all source processes:

```powershell
pnpm dev
```

Follow infrastructure logs:

```powershell
docker compose logs -f postgres redis mailpit
```

Run the complete application inside Docker when required:

```powershell
docker compose --profile application up -d --build
```

Stop the application while retaining data:

```powershell
docker compose down
```

Do not add `-v` unless the local PostgreSQL, Redis, documents, monitoring data and Mailpit data should be permanently deleted.

## Local email testing

Open `http://localhost:8025` after inviting an employee, requesting a password reset or triggering a verification message. Open the received message and use its link against the local web application. Mailpit captures the email on the computer and does not deliver it to the public internet.

## Optional monitoring

Start Prometheus and Grafana only when observability work is required:

```powershell
docker compose --profile monitoring up -d
```

- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3001`

Stop the optional services to reduce local resource use:

```powershell
docker compose --profile monitoring stop prometheus grafana
```

## Troubleshooting

### API does not become healthy

```powershell
docker compose logs api --tail 150
docker compose ps -a
```

Confirm PostgreSQL is healthy and that committed migrations complete without an error.

### Web shows a connection error

```powershell
Invoke-RestMethod http://localhost:4000/api/v1/ready
Invoke-RestMethod http://localhost:3000/api/health
```

Both commands must report a healthy status. Rebuild the web container if environment variables changed.

### Worker does not deliver local email

```powershell
docker compose logs worker --tail 150
docker compose ps mailpit redis
```

Confirm Mailpit and Redis are running, then trigger a fresh invitation or password-reset message.

### A demo account says "Invalid organization or credentials"

Usually the tenant is missing from the local database (for example after a fresh Docker volume) or the account is locked after five failed sign-ins.

```powershell
pnpm demo:fix
```

It re-applies the development seed (upserts only, so existing data is kept), clears login lockouts and lists any leftover manual-test employees without deleting them. Re-run it as often as needed.

### A port is already in use

Stop the application currently using ports `3000`, `4000`, `5432`, `6379` or `8025`, or change the matching host-side port in `docker-compose.yml`.

### Reset local data

Resetting volumes permanently removes the local database and uploaded documents. Create a backup first and use the destructive command only when a clean development database is genuinely required.

## Java API (apps/api-java)

The Spring Boot API in `apps/api-java` implements the same routes as the NestJS API against the same PostgreSQL database, so the web app works with either one. Prisma remains the schema owner.

Requirements: Temurin JDK 17 and Maven 3.9.

| Task                                                                                                              | Command (PowerShell, repo root)                                                                                            |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Start the Java API on 4001 and the website wired to it                                                            | `pnpm dev:java`                                                                                                            |
| Build and run all Java tests                                                                                      | `pnpm test:java`                                                                                                           |
| Read-only smoke test of about 70 endpoints against the API on 4001 (safe on demo data)                            | `pnpm smoke:java:reads`                                                                                                    |
| Reset the local demo database to a fresh seed (asks you to type YES; then rerun `pnpm dev:java`)                  | `pnpm demo:reset`                                                                                                          |
| Smoke tests, reads then writes, on a throwaway database (Docker Desktop must be running; never touches demo data) | `pnpm smoke:java`                                                                                                          |
| Browser suite against Java on a disposable database (Docker Desktop must be running)                              | `pnpm e2e:java`                                                                                                            |
| Screenshot comparison of 28 screens at desktop and phone width                                                    | `scripts\e2e-java.ps1 -Visual` (first time: add `-UpdateBaseline`; to accept a deliberate look change: `-ReplaceBaseline`) |
| Measure which `!important` declarations change anything                                                           | `scripts\e2e-java.ps1 -ImportantAudit` (about 20 minutes; writes `apps/web/e2e/.audit/important-audit.json`)               |
| Everything above in order, with one summary and a log in `verify-all.log`                                         | `pnpm verify:all` (add `-SkipVisual` to skip the screenshots)                                                              |

The website reaches the API through the `/api/citisphere` proxy. To point it at Java by hand, start it with `NEXT_PUBLIC_API_URL=/api/citisphere` and `API_PROXY_TARGET=http://localhost:4001/api/v1`. Note that `apps/web/.env.local` may set `NEXT_PUBLIC_API_URL` to `http://localhost:4000/api/v1`, which sends the browser straight to the NestJS port and skips the proxy; variables set in the shell take precedence over that file, which is why `pnpm dev:java` sets both.

Set `DEBUG_ERRORS=1` locally to include the root cause in a 500 response. Never set it outside local development. Set `EMAIL_DELIVERY_MODE=embedded` to have the API send queued email itself (the standalone worker is then optional), and `STORAGE_DRIVER=s3` with the `S3_*` variables for object storage.
