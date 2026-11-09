# Architecture audit

Verified from the repository on 2026-11-06. Where this differs from older documents, this file and the code win.

## Layout

| Path                 | What it is                                                                      |
| -------------------- | ------------------------------------------------------------------------------- |
| `apps/api`           | NestJS 11 modular monolith, Prisma 7 with the `pg` driver adapter               |
| `apps/web`           | Next.js 16 / React 19 client-rendered workspace, proxied same-origin to the API |
| `apps/worker`        | Standalone email-outbox poller; BullMQ is off by default and has no producers   |
| `packages/contracts` | Small shared type package                                                       |
| `packages/ui`        | Minimal shared UI package (22 lines); most UI lives in `apps/web/app`           |
| `infrastructure`     | Dockerfiles, Prometheus/Grafana, backup, restore, UAT and release scripts       |

Package manager: pnpm 11 workspaces. Runtime: Node 22.18+ (CI uses Node 24). Database: PostgreSQL 17.

## Request path

```text
Browser -> Next.js rewrite /api/citisphere -> NestJS /api/v1
  Global guards, in order: Throttler -> CSRF origin -> Session -> Role
  ValidationPipe (whitelist + forbidNonWhitelisted) -> Controller -> Service -> Prisma -> PostgreSQL
```

- `SessionGuard` reloads session, user, employee, organization and assignments on every request, so suspension, offboarding and role changes take effect immediately.
- `RoleGuard` is coarse: a handler's `@Roles` overrides the class's, and no `@Roles` means any authenticated user. Real scope enforcement is in services, through `auth/organization-scope.ts` and per-service helpers.
- `CsrfGuard` only enforces in production. It requires an allowed `Origin` on every state-changing request.

## Tenancy and authorization

Tenant isolation is enforced by the application, not the database:

- Services filter on `auth.organizationId`, which comes from the session.
- There is no PostgreSQL row-level security.
- Only `EmployeeWorkforceFact.employee` has a tenant-scoped composite foreign key. Other foreign keys are plain, so the database would accept a cross-tenant reference if application code ever allowed one.

Access model: `USER + ROLE + SCOPE`, using roles `EMPLOYEE`, `HR`, `EXECUTIVE` and scopes `SELF`, `DEPARTMENT`, `ORGANIZATION`. There is no CEO or HOD role.

Platform operators use a separate HMAC token and environment-based identity, with no tenant session.

## Decision chain as implemented

```text
Operational records
  -> EmployeeWorkforceFact (effective-dated snapshots)
  -> WorkforceHistoryService (headcount, joins/exits, movements, coverage)
  -> WorkforceInsightsService (six deterministic rules, fingerprint dedupe, OPEN/RESOLVED)
  -> WorkforceScenario (versioned, compared against the previous version)
  -> WorkforcePlan (DRAFT -> SUBMITTED -> APPROVED/REJECTED, ARCHIVED)
  -> RecruitmentDemand (one per approved positive-gap plan)
  -> JobOpening (one per demand, explicit HR action)
  -> JobApplication (APPLIED -> SCREENING -> INTERVIEW -> OFFER -> HIRED/REJECTED)
  -> Employee + invited User + onboarding (Serializable transaction)
  -> EmployeeWorkforceFact (start fact, closing the loop)
  -> GET /workforce-plans/:id/trace (added in this review: measured outcome)
```

Facts are full-state snapshots and the latest by `effectiveAt` wins. That design is simple and readable, but it makes the order of facts critical, which is why out-of-order changes are now rejected.

## Email

`EmailOutbox` is the durable source of truth, written in the same transaction as the business change. There are two delivery paths: the embedded poller in the API (`EMAIL_DELIVERY_MODE=embedded`) and `apps/worker`. Claims use `FOR UPDATE SKIP LOCKED` with a 10-minute stale lease. Redis and BullMQ are not part of email delivery. Rendering is duplicated between the two paths.

## Strengths

- Clear separation of `Employee` and `User`, with a small role model.
- Transactional outbox and effective-dated facts are the right foundations.
- Insights are deterministic and carry their evidence, with no opaque employee scoring anywhere in the code.
- A real integration suite against PostgreSQL exists, using isolated per-run schemas.

## Weaknesses

- Authorization logic is repeated per service (`isHr`, `scopedEmployee`, `employeeScope`, `departmentScope`). This duplication is how the Executive exposure in `SECURITY_REVIEW.md` arose. A shared policy layer is the most valuable structural change left.
- Large files: `people.service.ts`, `auth.service.ts` and `workforce.service.ts` are each near 1,000 lines. `workforce.service.ts` mixes profile, attendance, documents and lifecycle.
- Frontend: `workspace.tsx` is about 2,000 lines. Five stylesheets total about 27,000 lines, and `enterprise-polish.css` alone has over 1,000 `!important` rules, so style changes depend on load order.
- Email rendering and delivery logic exist twice, in `apps/api` and `apps/worker`.
- The throttler is in-memory, so limits are per instance and reset on restart.
