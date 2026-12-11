# CitiSphere

CitiSphere `0.2.0-alpha.1` is a production-oriented, multi-company people operations and workforce intelligence platform prepared for controlled role-based acceptance testing.

This repository contains the verified alpha foundation and connected people-workflow releases:

- Tenant-aware opaque cookie authentication
- Fictional local organization and user seed
- Employee, manager, HR, and department executive scopes
- People directory and complete HR invitation administration
- Governed employee record editing for identity, job, manager, department, team, location, and status
- Employee self-service and HR-managed private contact and emergency details
- Immutable, effective-dated employee change history with business reasons
- Company settings plus department, team, and location administration with safe deletion
- Single-use invitation activation, expiry, resend, revocation, CSV import, and delivery tracking
- Single-use password recovery with session revocation
- Authenticated password change and signed-in device management
- Leave balances, request submission, manager/HR decision, and balance updates
- HR-managed leave policies, automatic current-year balances, company holiday calendars, and employee cancellation
- Holiday-aware working-day calculation and scoped organization attendance register
- Notifications created from workflow outcomes
- HR audit log
- Employee profile and daily attendance check-in/check-out
- Permission-aware document upload, download, and persistent file storage
- Reusable onboarding/offboarding templates with relative due dates and auditable task progress
- Durable production email outbox for invitations, password resets, sign-in codes and security notices, with SMTP delivery, exponential retries, interrupted-job recovery, and HR delivery operations
- Optional email sign-in verification, login lockout protection, password changes, and signed-in device management
- S3-compatible production document storage with server-side encryption and presigned downloads
- Benefit-plan administration, employee enrollments, scope-aware workforce insights, and CSV reporting
- Recruitment job openings, applicant-stage tracking, and transactional candidate-to-employee conversion
- Connected hiring that creates the employee account, activation invitation, leave balances, and onboarding plan together
- Performance goals, review cycles, courses, and learning progress
- Platform operator authentication and transactional company provisioning
- Subscription records and plan limits
- Role-separated payroll preparation, executive approval, employee payslips, and audit events
- Employee service desk requests with HR ownership, resolution notes, notifications, and audit history
- Versioned policy publishing with employee acknowledgement tracking
- Privacy-threshold engagement pulses with anonymous response storage and protected analytics
- Role-aware BGO Pearl workspace with live people, organization structure, profile, and company settings screens
- Next.js web, NestJS API, PostgreSQL, Redis worker foundation, Prisma migrations, and Docker Compose
- Protected Prometheus metrics, structured request IDs, optional local Grafana/Prometheus monitoring, security scanning, load thresholds, backup checksums, and isolated restore drills
- Employee, HR, and executive acceptance smoke tests plus a formal human UAT workbook

## Java API

The backend is also implemented in Java (Spring Boot) in `apps/api-java`, running against the same database and serving the same routes. See `docs/LOCAL_DEVELOPMENT.md` (Java API section) and `docs/JAVA_MIGRATION.md`. Run it with `pnpm dev:java`.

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

It builds and starts the stack, waits for the API and web application, and verifies guarded routes for Employee, HR and Executive accounts. Follow the [guide demonstration runbook](./docs/DEMO_RUNBOOK.md) for the presentation order and fallback procedure.

Docker Compose includes Mailpit for safe local email testing. Open http://localhost:8025 after inviting an employee to read the real activation email. No external email account is needed locally.

The local Compose worker is intentionally pinned to Mailpit on port 1025 and waits for the API migration/health check before starting. In the free production topology, the API drains the same durable email outbox with provider-agnostic SMTP configuration, so a separate always-on worker is not required.

To test connected hiring, sign in as HR, open **Recruitment**, move a candidate to **Offer**, and choose **Hire**. CitiSphere creates the employee record and onboarding plan atomically, then queues the activation email in Mailpit. Reusable playbooks are managed from **Onboarding → Templates** or **Offboarding → Templates**.

For production delivery, configure the environment variables documented in `production.env.example` through the hosting provider. The free topology uses `EMAIL_DELIVERY_MODE=embedded`, so the API drains the durable outbox without a separate always-on worker. A standalone worker remains available for topologies that explicitly select worker delivery. Never commit real SMTP passwords.

For a complete local setup, follow [docs/LOCAL_DEVELOPMENT.md](./docs/LOCAL_DEVELOPMENT.md). For staging and production, follow [docs/DEPLOY_ALPHA_STEP_BY_STEP.md](./docs/DEPLOY_ALPHA_STEP_BY_STEP.md). The shorter infrastructure reference remains in [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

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

- [User manual](./docs/USER_MANUAL.md)
- [Project overview and demonstration flow](./docs/PROJECT_OVERVIEW.md)
- [Product feature guide](./docs/FEATURE_GUIDE.md)
- [Local development guide](./docs/LOCAL_DEVELOPMENT.md)
- [Alpha release gate](./docs/ALPHA_RELEASE.md)
- [Role-based UAT](./docs/UAT.md)
- [Threat model](./docs/THREAT_MODEL.md)
- [Privacy review](./docs/PRIVACY_REVIEW.md)
- [Security and production operations](./docs/SECURITY.md)
- [Launch readiness gate](./docs/LAUNCH_READINESS.md)
- [Technical release evidence](./docs/TECHNICAL_RELEASE_EVIDENCE.md)
- [Incident response runbook](./docs/INCIDENT_RESPONSE.md)
- [Data retention and tenant termination](./docs/DATA_RETENTION.md)
- [Privileged access review](./docs/ACCESS_REVIEW.md)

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

See [PRODUCT_MASTER_PLAN.md](./docs/PRODUCT_MASTER_PLAN.md) for the roadmap and product boundaries.
