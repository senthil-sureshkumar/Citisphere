# Run CitiSphere locally

The recommended local setup uses Docker Desktop. It starts the web application, API, worker, PostgreSQL, Redis and a safe local email inbox with one command.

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

## First start with Docker

1. Open Docker Desktop and wait until the engine reports that it is running.
2. Open PowerShell and enter the project directory:

   ```powershell
   cd "D:\Projects\Citisphere"
   ```

3. Build and start every core service:

   ```powershell
   docker compose up -d --build
   ```

4. Confirm the containers:

   ```powershell
   docker compose ps
   ```

   PostgreSQL, Redis, API, web and Mailpit should show `healthy`. The worker should show `Up`.

5. Open the local services:

   - CitiSphere: `http://localhost:3000`
   - API readiness: `http://localhost:4000/api/v1/ready`
   - API documentation: `http://localhost:4000/api/docs`
   - Mailpit inbox: `http://localhost:8025`

## Local accounts

Use company code `northstar-labs` and password `CitiSphere2026!`.

| Workspace | Email |
|---|---|
| Employee | `olivia@northstar.local` |
| HR | `maya@northstar.local` |
| Department executive | `aaron@northstar.local` |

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

Follow logs:

```powershell
docker compose logs -f api web worker
```

Rebuild after source or dependency changes:

```powershell
docker compose up -d --build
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

## Run source applications outside Docker

Use this mode when working directly on the web or API source.

1. Start infrastructure:

   ```powershell
   docker compose up -d postgres redis mailpit
   ```

2. Install dependencies and prepare the database:

   ```powershell
   pnpm install
   pnpm db:generate
   pnpm db:deploy
   pnpm db:seed
   ```

3. Start the web and API development processes:

   ```powershell
   pnpm dev
   ```

4. In a second PowerShell window, start the email worker:

   ```powershell
   cd "D:\Projects\Citisphere"
   pnpm --filter @citisphere/worker dev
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
