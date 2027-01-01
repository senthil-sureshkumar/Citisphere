# CitiSphere

**Workforce intelligence and HR management for growing organisations.** CitiSphere joins everyday people operations with explainable analytics and human-governed workforce planning, so a workforce need becomes an approved plan, an opening and a hire in one traceable chain.

Status: working academic prototype (`0.2.0-alpha.1`), validated on two isolated demo organisations with fictional data. It is not yet deployed for real employee data.

## Screenshots

All data shown is fictional.

| Light                                                         | Dark                                                             |
| ------------------------------------------------------------- | ---------------------------------------------------------------- |
| ![HR overview, light](docs/screenshots/hr-overview-light.png) | ![HR overview, dark](docs/screenshots/hr-overview-dark.png)      |
| ![Employee home, light](docs/screenshots/employee-home.png)   | ![Executive overview, dark](docs/screenshots/executive-dark.png) |
| ![Public home page](docs/screenshots/home.png)                | ![Employee home, dark](docs/screenshots/employee-home-dark.png)  |
| ![Sign-in](docs/screenshots/sign-in.png)                      | ![People directory](docs/screenshots/people.png)                 |

## What makes it different

- **From insight to hire in one loop.** Insight, scenario, approved plan, demand, opening, candidate, hire, workforce history.
- **Decisions stay with people.** Insights advise only. Plans need independent executive approval and keep a decision trace.
- **Privacy by role and scope.** Executives see payroll totals, never individual pay. Engagement pulses are anonymous and threshold-protected.
- **Explainable numbers.** Every metric states its scope, period, method and evidence.
- **Three workspaces.** Employee, HR and Executive, each with its own tone, navigation and access rules, on a multi-tenant base where every query is scoped to the organisation.

## What is in the product

- **Access and security:** cookie sessions, Argon2 password hashing, role and scope checks, lockout after five failed sign-ins, email one-time codes, password recovery, device management
- **People and organisation:** directory, governed record edits with effective-dated history, departments, teams, locations, onboarding and offboarding plans, CSV import
- **Time:** leave policies and balances with independent approval, holiday calendars, shifts, attendance
- **Payroll:** HR prepares runs, an executive approves them, employees read their payslips
- **Talent:** recruitment pipeline with connected candidate-to-employee conversion, goals, review cycles, learning
- **Workforce planning:** explainable insights, scenarios, workforce plans, decision trace
- **HR operations:** assets, expenses, benefits, policies with acknowledgement, service desk
- **Platform:** audit log, document storage (local or S3-compatible), webhooks, email outbox, operator console, subscription plans

## Stack

Next.js 16 and React 19 (`apps/web`), Spring Boot 3.3 on Java 17 (`apps/api-java`), PostgreSQL. The earlier NestJS API (`apps/api`) is being retired; it still owns the database migrations for now.

## Quality evidence

`pnpm verify:all` runs four stages: Java unit and architecture tests, read and write smoke tests on a disposable database, a Playwright browser suite (25 tests including 8 accessibility audits), and visual regression across 28 screens at desktop and phone width.

Not yet verified: S3 storage against a real bucket, the email sign-in flow and webhook delivery against real services.

## Java API

The backend is also implemented in Java (Spring Boot) in `apps/api-java`, running against the same database and serving the same routes. See `docs/development/LOCAL_DEVELOPMENT.md` (Java API section) and `docs/development/JAVA_MIGRATION.md`. Run it with `pnpm dev:java`.

## Requirements

- Node.js 22.18 or newer
- pnpm 11
- Docker Desktop

## Local development

From PowerShell:

```powershell
cd "D:\Projects\Citisphere"
pnpm install
docker compose up -d
pnpm db:setup
pnpm dev
```

The default Compose profile starts PostgreSQL, Redis and Mailpit. `pnpm dev` starts the API, web application and worker from source in one terminal.

Open:

- Web: http://localhost:3000
- API health: http://localhost:4000/api/v1/health
- API documentation: http://localhost:4000/api/docs
- Local email inbox: http://localhost:8025

Stop services:

```powershell
docker compose down
```

This preserves the database volumes. Do not add `-v` unless you intentionally want to erase the new application's local development data.

To build and run the complete application inside Docker instead, use:

```powershell
docker compose --profile application up -d --build
```

For a guide demonstration, use the single verification command after Docker Desktop reports **Engine running**:

```powershell
pnpm demo:verify
```

It builds and starts the stack, waits for the API and web application, and verifies guarded routes for Employee, HR and Executive accounts. Follow the [guide demonstration runbook](./docs/product/DEMO_RUNBOOK.md) for the presentation order and fallback procedure.

Docker Compose includes Mailpit for safe local email testing. Open http://localhost:8025 after inviting an employee to read the real activation email. No external email account is needed locally.

The local Compose worker is intentionally pinned to Mailpit on port 1025 and waits for the API migration/health check before starting. In the free production topology, the API drains the same durable email outbox with provider-agnostic SMTP configuration, so a separate always-on worker is not required.

To test connected hiring, sign in as HR, open **Recruitment**, move a candidate to **Offer**, and choose **Hire**. CitiSphere creates the employee record and onboarding plan atomically, then queues the activation email in Mailpit. Reusable playbooks are managed from **Onboarding → Templates** or **Offboarding → Templates**.

For production delivery, configure the environment variables documented in `production.env.example` through the hosting provider. The free topology uses `EMAIL_DELIVERY_MODE=embedded`, so the API drains the durable outbox without a separate always-on worker. A standalone worker remains available for topologies that explicitly select worker delivery. Never commit real SMTP passwords.

For a complete local setup, follow [docs/development/LOCAL_DEVELOPMENT.md](./docs/development/LOCAL_DEVELOPMENT.md). For staging and production, follow [docs/deploy/DEPLOY_ALPHA_STEP_BY_STEP.md](./docs/deploy/DEPLOY_ALPHA_STEP_BY_STEP.md). The shorter infrastructure reference remains in [docs/deploy/DEPLOYMENT.md](./docs/deploy/DEPLOYMENT.md).

## Fictional development accounts

Company code: `northstar-labs`

| Experience                     | Email                    |
| ------------------------------ | ------------------------ |
| HR                             | `maya@northstar.local`   |
| Manager / Department executive | `aaron@northstar.local`  |
| Employee                       | `olivia@northstar.local` |

Local-only password: `CitiSphere2026!`

These users and Northstar Labs are fictional. Production environments must never run `prisma db seed`.

## Verification

```powershell
pnpm typecheck
pnpm build
pnpm test
```

Complete alpha release verification:

```powershell
$env:CITISPHERE_UAT_PASSWORD = 'CitiSphere2026!'
pnpm release:verify
```

Release governance:

- [User manual](./docs/product/USER_MANUAL.md)
- [Project overview and demonstration flow](./docs/product/PROJECT_OVERVIEW.md)
- [Product feature guide](./docs/product/FEATURE_GUIDE.md)
- [Local development guide](./docs/development/LOCAL_DEVELOPMENT.md)
- [Alpha release gate](./docs/deploy/ALPHA_RELEASE.md)
- [Role-based UAT](./docs/quality/UAT.md)
- [Threat model](./docs/security/THREAT_MODEL.md)
- [Privacy review](./docs/security/PRIVACY_REVIEW.md)
- [Security and production operations](./docs/SECURITY.md)
- [Launch readiness gate](./docs/deploy/LAUNCH_READINESS.md)
- [Technical release evidence](./docs/deploy/TECHNICAL_RELEASE_EVIDENCE.md)
- [Incident response runbook](./docs/security/INCIDENT_RESPONSE.md)
- [Data retention and tenant termination](./docs/security/DATA_RETENTION.md)
- [Privileged access review](./docs/security/ACCESS_REVIEW.md)

## Repository

```text
apps/web       Next.js customer workspace
apps/api       NestJS API and Prisma schema
apps/worker    Background worker foundation
packages/ui    BGO Pearl shared UI
packages/contracts Shared API contracts
docs           Product and engineering documentation
infrastructure Docker build definitions
```

See [PRODUCT_MASTER_PLAN.md](./docs/product/PRODUCT_MASTER_PLAN.md) for the roadmap and product boundaries.
