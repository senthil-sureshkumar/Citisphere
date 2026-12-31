# CitiSphere Project Overview

## Product purpose

CitiSphere is a multi-company people operations and workforce-intelligence platform. It connects the employee system of record, day-to-day HR workflows, and governed reporting so that employees, People Operations teams, and executives work from the same source of truth.

The product has three primary experiences:

| Experience | Default scope              | Purpose                                                                                                                                                                           |
| ---------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Employee   | Self                       | Maintain personal details, attendance, leave, goals, learning, pay, documents, policies, requests, notifications, and account security.                                           |
| HR Manager | Organization               | Operate people records, access, recruitment, lifecycle tasks, time, payroll preparation, performance, learning, engagement, policy, service, reporting, and settings.             |
| Executive  | Organization or department | Review workforce, talent, performance, experience, workload, compensation, hiring, planning, risk, reports, and auditable decisions while retaining employee self-service access. |

Role assignment and data scope are separate. An executive may have organization scope, while a Department Head receives department scope. Every signed-in executive is also an employee and can switch between personal and leadership workspaces.

## Architecture

```text
Browser
  └─ Next.js web application (apps/web, port 3000)
       └─ same-origin /api/citisphere proxy
            └─ NestJS API (apps/api, port 4000)
                 ├─ PostgreSQL + Prisma migrations
                 ├─ document storage (local or S3-compatible)
                 └─ durable email outbox
                      └─ Redis-backed worker (apps/worker)
                           └─ Mailpit locally or SMTP in production
```

Shared request and response contracts live in `packages/contracts`; shared visual primitives live in `packages/ui`. The API establishes an opaque, HTTP-only cookie session. API guards derive the active organization, role, department, and scope for every request. The browser does not decide authorization.

## Connected workflows

- Authentication: company-aware login, optional email verification, MFA challenge, password recovery, password change, session management, and lockout protection.
- Invitations: single and CSV employee invitations, expiry, resend, revoke, activation, delivery tracking, and temporary onboarding state.
- People: scoped directory; search, department/team/status filters, sorting and pagination; employment and private contact editing; effective-dated change history.
- Organization: departments, teams, locations, reporting relationships, company branding, locale, timezone, and currency.
- Time: attendance check-in/out, attendance register, holidays, leave policies, balances, requests, cancellation, approval or rejection.
- Recruitment and lifecycle: approved roles, applicants, stage movement, transactional hire conversion, reusable onboarding/offboarding plans, owners, due dates, and completion.
- Growth: goals, progress, performance cycles, reviews, courses, enrollments, and learning progress.
- Reward: payroll runs, preparation and approval separation, scoped compensation reporting, benefits, enrollment, and private payslips.
- Employee experience: service requests, resolution notes, versioned policies, acknowledgements, engagement pulses, anonymity thresholds, and workload indicators.
- Intelligence and governance: role-aware dashboards, search, workforce measures, CSV reports, notifications, audit history, request identifiers, metrics, backup and restore tooling.

Workflow mutations use the database as the source of truth. Important outcomes create audit events and, where relevant, recipient notifications. The web interface reloads the affected record set after a successful mutation rather than pretending a change succeeded locally.

## Local development

Prerequisites: Docker Desktop, Node.js 22.18 or newer, and pnpm 11.

The simplest start uses the complete Compose stack:

```powershell
cd "D:\Projects\Citisphere"
docker compose up --build -d
docker compose ps
```

Open:

- Product: <http://localhost:3000>
- API readiness: <http://localhost:4000/api/v1/ready>
- API documentation: <http://localhost:4000/api/docs>
- Local email inbox: <http://localhost:8025>

If a service is unhealthy, inspect it with `docker compose logs api --tail 150`, `docker compose logs web --tail 150`, or `docker compose logs worker --tail 150`. Stop with `docker compose down`; database and document volumes are preserved.

Local fictional company code: `northstar-labs`. Employee, HR, and executive accounts are documented in `README.md`; their shared local-only password is `CitiSphere2026!`.

## Demonstration flow

1. Open the public homepage and select **Launch Demo**.
2. Enter the Employee workspace. Show personal profile, attendance check-in/out, leave balance and request creation, goals, learning, pay, documents, requests, and notifications.
3. Return to demo access and enter the HR Manager workspace. Show the filtered people directory, employee record changes, company access invitations, recruitment, onboarding, leave approval, payroll preparation, policy publishing, engagement, reports, audit history, and company settings.
4. Return to demo access and enter the Executive workspace. Compare CEO organization scope with Department Head department scope, then show workforce, performance, experience, workload, hiring, compensation, risk, reports, and personal employee tools.
5. Demonstrate a connected transaction: submit leave as an employee, approve it as HR, then confirm the status, notification, dashboard count, and audit entry.
6. Demonstrate access control by opening a URL outside the current role. CitiSphere presents an explicit Access Restricted screen and does not request or reveal unauthorized records.

## Verification before sharing

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

For a running local stack, execute `pnpm uat`. Complete the human role checklist in `docs/quality/UAT.md` with an HR representative, an employee, and an executive before promoting a release.

## Deployment model

Deploy the web, API, worker, PostgreSQL, Redis, object storage, and SMTP provider as separate production resources. Build the web with `NEXT_PUBLIC_API_URL=/api/citisphere` and route that same-origin path to the API. Keep database URLs, token secrets, SMTP credentials, storage credentials, metrics tokens, and platform-operator credentials server-side.

Production must run `prisma migrate deploy`, but must not run the fictional development seed. Configure secure cookies, HTTPS, a single allowed web origin, encrypted object storage, database backups, health checks, worker monitoring, and email-domain authentication. Detailed environment and infrastructure steps are in `docs/deploy/DEPLOYMENT.md` and `docs/deploy/DEPLOY_ALPHA_STEP_BY_STEP.md`.

## Current product boundary

The repository implements the application and its connected development data. Commercial payment capture and automated subscription billing are intentionally deferred; the pricing experience is demonstrative and does not charge a card. Production launch additionally requires organization-specific legal content, verified email domains, external storage, secrets management, observability destinations, backup ownership, and a completed security/privacy review.
