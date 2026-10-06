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

### A port is already in use

Stop the application currently using ports `3000`, `4000`, `5432`, `6379` or `8025`, or change the matching host-side port in `docker-compose.yml`.

### Reset local data

Resetting volumes permanently removes the local database and uploaded documents. Create a backup first and use the destructive command only when a clean development database is genuinely required.
