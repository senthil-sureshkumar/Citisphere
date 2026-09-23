# Local development without Docker

Docker is not required for day-to-day CitiSphere development. The Dockerfiles and Compose configuration remain in the repository for staging, release verification and deployment only.

## Required software

- Node.js 22 LTS
- pnpm
- PostgreSQL 17, either installed locally or provided by a development database
- Redis, either installed locally or provided by a development service

Email delivery is optional during ordinary UI development. Configure SMTP only when testing invitations, password recovery or notifications.

## First-time setup

Open PowerShell or the integrated terminal in Visual Studio Code:

```powershell
cd "D:\Projects\Citisphere"
corepack enable
pnpm install
```

Create the local environment file from the repository example:

```powershell
Copy-Item .env.example .env
```

If an application package contains its own `.env.example`, copy that file beside it as `.env.local` or `.env`, following the comments in that example.

Configure at least these values with development-only credentials:

```dotenv
DATABASE_URL=postgresql://citisphere:change-this-locally@localhost:5432/citisphere
REDIS_URL=redis://localhost:6379
WEB_URL=http://localhost:3000
API_URL=http://localhost:4000
NEXT_PUBLIC_API_URL=http://localhost:4000
```

Keep secrets out of Git. Never commit populated `.env` or `.env.local` files.

## Database preparation

Start PostgreSQL and Redis through Windows Services, WSL, or their hosted development providers. Confirm that both connection URLs in `.env` are reachable.

Run the repository database setup scripts:

```powershell
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

The seed command is only needed for a new development database or when sample data must be restored.

## Start the application

The normal development command is:

```powershell
pnpm dev
```

This should start the packages configured by the workspace. The usual local addresses are:

- Website: `http://localhost:3000`
- API: `http://localhost:4000`

For focused development, run packages in separate Visual Studio Code terminals:

```powershell
pnpm --filter web dev
```

```powershell
pnpm --filter api dev
```

```powershell
pnpm --filter worker dev
```

The worker is only necessary when testing queued email, invitation or background-processing workflows. Frontend-only styling work normally requires the web application and an accessible API.

## Recommended Visual Studio Code workflow

1. Open `D:\Projects\Citisphere` as the workspace folder.
2. Open three integrated terminals named `Web`, `API` and `Worker`.
3. Start PostgreSQL and Redis outside the application.
4. Run the corresponding `pnpm --filter ... dev` command in each terminal.
5. Keep browser developer tools open while working on layout and API integration.
6. Run checks before committing changes.

```powershell
pnpm lint
pnpm test
pnpm build
```

## When Docker is used

Do not run Docker while implementing ordinary product features or UI changes. Use it only for:

- Production-like integration testing
- Release verification
- Testing the final container images
- Staging or infrastructure deployment
- Reproducing environment-specific failures

Before a release, the complete container stack can still be verified with the existing Compose configuration. No Docker files should be deleted during product development.

## Common problems

### Website opens but data does not load

Confirm that the API is running on port `4000` and that `NEXT_PUBLIC_API_URL` points to it. Restart the web development server after changing a public Next.js environment value.

### API cannot start

Check `DATABASE_URL`, confirm PostgreSQL is running and apply pending migrations.

### Queued work is not processed

Confirm Redis is reachable and start the worker package.

### Port already in use

Find the process using the port:

```powershell
Get-NetTCPConnection -LocalPort 3000,4000 -ErrorAction SilentlyContinue
```

Stop the previous development process or configure an unused port.
