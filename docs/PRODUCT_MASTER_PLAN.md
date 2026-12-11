# CitiSphere — Production Product Master Plan

Status: Product definition draft 1  
Workspace: `D:\Projects\Citisphere`  
Release status: controlled alpha, not approved for general availability

## 1. Vision

CitiSphere is a multi-company people operations and workforce intelligence platform. Employees receive dependable self-service, managers receive scoped team tools, HR operates the employee lifecycle, and leaders receive permission-aware evidence for workforce decisions.

**Product promise: Every people moment is connected, understandable, and actionable.**

## 2. Initial market

- India-first organizations with 25–500 employees.
- Technology, education, professional services, agencies, and multi-location companies.
- Buyers: founders, HR leaders, People Operations, CEOs, and finance leaders.
- Build localization into the architecture from the beginning.
- Do not claim statutory payroll or legal compliance without qualified specialists.

## 3. Differentiation

1. Calm, modern employee experience using BGO Pearl.
2. One effective-dated employee lifecycle record.
3. Strong tenant, role, relationship, scope, and field-level privacy.
4. Explainable workforce signals linked to source records.
5. Configurable workflows without enterprise complexity.
6. Fast company setup, imports, and invitation-based activation.

## 4. Product principles

- Deny access by default; backend authorization is authoritative.
- Workflow before dashboard: modules must complete meaningful work.
- One source of truth for people, jobs, teams, employment, and compensation.
- Important changes retain effective dates, history, actor, reason, before, and after.
- Analytics show formula, source, scope, freshness, and data quality.
- Automation may assist; accountable people approve sensitive decisions.
- Accessibility, responsiveness, error handling, and auditability are acceptance criteria.

## 5. Users and access

### Employee

Personal profile, attendance, leave, goals, reviews, learning, documents, payslips, benefits, requests, policies, and notifications.

### Manager

Employee abilities plus permitted direct/reporting-tree approvals, calendars, goals, check-ins, feedback, workload, skills, and lifecycle tasks. Manager is a scoped relationship, not a fourth main role.

### HR / People Operations

Granular permissions for people, organization structure, recruitment, lifecycle, attendance, leave, documents, policies, performance, learning, engagement, compensation inputs, reports, and audit. HR is not automatically a super-administrator.

### Executive

- CEO: organization-wide strategic view.
- CFO: workforce cost, approved compensation, and headcount plans.
- CTO/function executive: organization and function views.
- Department head: department-only people and intelligence.

### Company owner

Subscription, identity, integrations, security policies, roles, and administrators.

### CitiSphere operator

Tenant provisioning, service health, billing, and audited support. No silent access to customer employee data.

Authorization evaluates:

```text
tenant + user + role + permission + scope + relationship + record sensitivity + action
```

Scopes: SELF, DIRECT_REPORTS, REPORTING_TREE, TEAM, DEPARTMENT, LOCATION, LEGAL_ENTITY, ORGANIZATION, and SELECTED_EMPLOYEES.

## 6. Product navigation

### My Space

Home, profile, attendance, leave, goals/reviews, learning, documents, payslips, benefits, requests, policies, and notifications.

### Team Space

Overview, calendar, approvals, check-ins, goals, performance, workload, skills, hiring, and onboarding tasks.

### People Operations

People, organization, recruitment, onboarding, attendance, leave, documents, policies, cases, performance, learning, engagement, compensation/payroll inputs, offboarding, reports, and audit.

### Organization Intelligence

Headcount, plans, hiring, retention, absence, skills, engagement, performance, workforce cost, scenarios, reports, and executive briefings.

### Administration

Company/legal entities, locations, jobs/levels, organization structure, permissions, custom fields, workflows, integrations, templates, identity/security, imports/exports, and billing.

## 7. Release roadmap

### Release 1 — Production foundation and Core HR

- Multi-tenant organization architecture.
- Invitations, activation, login, logout, password reset, sessions, and MFA foundation.
- Organization setup wizard.
- Employee records and directory.
- Jobs, levels, teams, departments, locations, managers, and employment statuses.
- Role and scope permission engine.
- Employee and manager self-service.
- Secure documents in object storage with metadata and audit history.
- Transactional email and notifications.
- Leave policies, balances, requests, approvals, and calendars.
- Attendance events, corrections, approvals, and summaries.
- Validated CSV employee import.
- Operational reports and audit logs.
- Company administration and CitiSphere control plane.

Release gate: a real company can be provisioned, invite users, operate core HR workflows, manage files, and audit changes with no sample-data fallback.

### Release 2 — Hiring and lifecycle automation

Requisitions, career/application experience, ATS, interviews, scorecards, offers, onboarding, probation, transfers, promotions, workflow builder, offboarding, assets, access removal, knowledge transfer, and exit feedback.

### Release 3 — Performance and growth

Goals/OKRs, check-ins, feedback, review cycles, calibration, skills, learning, certifications, development plans, and career paths.

### Release 4 — Engagement, compensation, and intelligence

Surveys with anonymity thresholds, action plans, compensation bands/reviews, payroll inputs/validation/export, payslips, headcount planning, scenarios, explainable alerts, and scheduled briefings.

### Later releases

SSO/SCIM, public APIs/webhooks, integration marketplace, regional packs, mobile/PWA after workflow validation, statutory payroll with specialists, and permission-aware cited AI assistance.

## 8. Product and engineering improvements

### Product and UX

- Real tenant users and assignments replace sample-only access.
- Separate company administration, HR work, and platform operations.
- Replace generic popups with domain workflows and explicit outcomes.
- Add configurable states, approvals, reasons, ownership, due dates, SLAs, and histories.
- Add bulk actions, saved filters, imports, exports, scheduled reports, drafts, and undo.
- Implement loading, empty, error, permission-denied, and recovery states for every module.
- Formalize BGO Pearl design tokens and reusable components.
- Use at least 16px body text, consistent spacing, responsive layouts, role-aware navigation, global search, accessible tables/forms/dropdowns, keyboard support, and reduced motion.
- Keep dark mode outside the first release.

### Engineering

- Build a new monorepo with web, API, worker, UI, database, contracts, and observability packages.
- Use a modular-monolith backend with explicit domain boundaries.
- Generate and version API contracts.
- Never seed production during application startup.
- Apply reviewed migrations through CI/CD.
- Isolate development, test, staging, and production data.
- Use queues for email, reports, imports, exports, reminders, and schedules.
- Store files in S3-compatible storage; store only metadata in PostgreSQL.
- Add idempotency for invitations, imports, payments, and retried operations.
- Use a transactional outbox for reliable emails/events.
- Enforce subscription entitlements in the backend.
- Use feature flags for controlled releases.

## 9. Architecture

```text
Citisphere/
  apps/
    web/                 Next.js public and customer application
    api/                 NestJS modular API
    worker/              Queues and scheduled jobs
  packages/
    ui/                  BGO Pearl component system
    database/            Prisma schema and migrations
    contracts/           DTO and event schemas
    config/              Shared tooling and environment rules
    observability/       Logs, metrics, traces
  infrastructure/
  docs/
  tests/
```

Runtime: Next.js, NestJS, PostgreSQL, Prisma, Redis/BullMQ, S3 or R2, transactional email, payment provider, monitoring, logs, traces, metrics, and uptime checks.

Start as a modular monolith. Extract services only when independent scaling, ownership, reliability, or regulatory boundaries justify the cost.

## 10. Domain boundaries

- Identity and access
- Tenancy and subscriptions
- Organization and job architecture
- People and employment
- Documents
- Attendance and leave
- Recruitment
- Onboarding and offboarding
- Workflows and approvals
- Performance and goals
- Learning and skills
- Engagement
- Compensation and payroll inputs
- Communications
- Reporting and workforce intelligence
- Audit and compliance
- Platform operations

Domains communicate through explicit services and versioned events rather than directly querying one another's data without ownership rules.

## 11. Data rules

- Every tenant-owned record contains `organization_id` and compound indexes.
- Use UUID/CUID technical identifiers and tenant-specific employee numbers.
- Employment, job, manager, team, location, and compensation facts are effective-dated.
- Store timestamps in UTC and render in organization/user time zones.
- Store money in integer minor units plus ISO currency.
- Use validated schemas rather than uncontrolled JSON.
- Restrict deletion of audit-significant records; define retention and anonymization.
- Separate operational data from analytics aggregates.
- Every metric carries calculation version and freshness.

## 12. Authentication and security

- Company owner receives a hashed, single-use, expiring activation link; passwords are never emailed.
- Argon2id password hashing.
- Short access sessions and rotating refresh sessions in secure HTTP-only cookies.
- Email verification, reset, session/device management, revoke-all, throttling, and lockout.
- MFA for tenant administrators and CitiSphere operators.
- SSO-ready identity abstraction.
- Platform-operator identity is isolated from tenant identity.
- Strict validation and safe serialization.
- CSRF, XSS, SSRF, injection, upload, and authorization protections.
- MIME validation, malware scanning, upload limits, and signed file URLs.
- Central secret management and encryption.
- Immutable audit for privileged actions.
- Data export, retention, anonymization, and tenant termination workflows.
- Automated backup and restoration exercises.
- Dependency, container, secret, and code scanning.
- Threat modelling and penetration testing before real employee data.
- Privacy notice, DPA, subprocessor register, and incident procedure before commercial launch.

## 13. Workflow engine

Support event/date/manual triggers; conditions; tasks, approvals, messages, documents, updates, webhooks, delays, and branches; dynamic ownership; SLA/escalation/delegation; retry/cancel; versioned definitions; and full execution history.

Use it for onboarding, leave, employee changes, probation, policy acknowledgements, compensation approval, and offboarding.

## 14. Analytics and AI

Create a metric catalog defining owner, formula, scope, source, and refresh time. Permit drill-down only to authorized source records. Enforce small-group privacy thresholds and data-quality warnings.

AI arrives after trustworthy analytics. It retrieves only permitted data, cites records and calculations, separates suggestion from execution, requires confirmation for mutation, and never autonomously makes hiring, firing, promotion, pay, or disciplinary decisions.

## 15. Integrations

Foundation: versioned REST API, signed webhooks, retries, replay protection, OAuth connection framework, encrypted tenant credentials, sync status, and repair controls.

Priority:

1. Email and calendar.
2. Slack or Microsoft Teams notifications/approvals.
3. Identity providers.
4. Accounting and payroll exports.
5. Attendance devices.
6. E-signature and background verification.
7. Public API and marketplace.

## 16. Commercial model

- Team: core records, directory, leave, documents, basic reports.
- Starter: attendance, onboarding, goals, engagement, workflow templates.
- Professional: ATS, performance cycles, advanced workflows, executives, audit, integrations.
- Enterprise: SSO, custom roles, extended retention, sandbox, advanced security, migration assistance, SLA.

Lock employee-band versus per-employee pricing, trial rules, annual discount, storage/email limits, implementation fee, overages, and suspension policy before billing development.

## 17. Quality targets

- 99.9% availability after paid launch.
- P95 normal API reads below 400ms.
- P95 authenticated interaction below 2.5s on typical broadband.
- Zero accepted cross-tenant access in automated security tests.
- Queue retries, dead-letter handling, and point-in-time database recovery.
- Published incident process and tested recovery objectives.

## 18. Testing

- Unit tests for permissions, calculations, states, and policies.
- Integration tests using real PostgreSQL.
- Contract tests for API schemas.
- Playwright end-to-end tests.
- Adversarial tenant/scope isolation suite.
- Accessibility, performance, migration, backup-restore, and disaster tests.

Critical vertical slice:

```text
Provision company
→ invite owner
→ activate account
→ configure organization
→ create/import employee
→ invite employee
→ employee logs in
→ employee requests leave
→ manager approves
→ HR sees the outcome
→ audit log records everything
```

## 19. Environments and CI/CD

- Local Docker development with fictional data.
- Isolated automated test database.
- Production-like staging with synthetic data.
- Fully isolated production secrets, storage, and database.

CI gates: formatting, linting, type checking, unit/integration/security/build; preview deployment; reviewed migrations; staging smoke/E2E; initial manual production approval; automated migration deployment; post-deployment health checks; rollback or forward-fix plan.

## 20. Observability and operations

- Structured logs with request, tenant, actor, trace, and release identifiers—never secrets or sensitive bodies.
- Error monitoring, performance metrics, distributed tracing, queue/email/integration health, and critical-journey uptime checks.
- Support console exposes tenant and service health before any customer-data access.
- Runbooks cover login, email, queues, database, storage, imports, migrations, and deployments.

## 21. Success metrics

- Time to first invited employee.
- Organization setup and account activation rates.
- Workflow completion and onboarding timeliness.
- HR handling time per lifecycle event.
- Monthly activity by employee, manager, HR, and executive.
- Feature adoption by organization and role.
- Workflow failure, support volume, performance, and data-correction rates.
- Renewal, expansion, and customer-reported time saved.

Never use invasive surveillance or individual productivity scoring.

## 22. Risks

- Scope explosion: enforce release gates and exclusions.
- Payroll/legal complexity: inputs and exports first; specialists before calculations or claims.
- Cross-tenant exposure: centralized authorization, tenant constraints, adversarial tests.
- Untrusted analytics: metric catalog, freshness, explainability, and drill-down.
- AI harm: permission-aware retrieval, citations, approval, prohibited decisions.
- Email failure: outbox, retries, provider webhooks, and delivery status.
- Broken migrations: staging rehearsal, backups, expand/migrate/contract, CI deploy.
- Knowledge concentration: architecture records, runbooks, user guides, onboarding, and review.

## 23. Delivery roadmap

1. Discovery/specification, 2–4 weeks: interviews, MVP, terminology, permissions, workflows, requirements, domain model, screen map, architecture decisions.
2. Foundation, 4–6 weeks: monorepo, design system, CI/CD, tenancy, identity, audit, email, queue, storage, and observability.
3. Core HR MVP, 8–12 weeks: setup, organization, people, invitations, self-service, documents, leave, attendance, reports, and control plane.
4. Pilot hardening, 4–6 weeks: imports, support, performance, security, accessibility, backup restoration, runbooks, and documentation.
5. Private pilot: 1–3 design partners with formal support and minimal sensitive data.
6. Expansion: validated lifecycle, talent, engagement, compensation, and intelligence modules.

## 24. Decisions required before feature coding

1. First customer segment and country boundary.
2. MVP inclusions and exclusions.
3. Complete role, permission, and scope matrix.
4. Navigation for every role.
5. Company activation and invitation journey.
6. Attendance model and leave rules.
7. Document categories and retention.
8. Subscription entitlements and pricing basis.
9. Hosting region, backup, and recovery requirements.
10. Pilot legal/privacy requirements and success criteria.

## 25. Next documents

Create and approve before domain implementation:

1. `PRODUCT_REQUIREMENTS.md`
2. `MVP_SCOPE.md`
3. `ROLE_PERMISSION_MATRIX.md`
4. `SCREEN_AND_NAVIGATION_MAP.md`
5. `DOMAIN_MODEL.md`
6. `ARCHITECTURE_DECISIONS.md`
7. `SECURITY_AND_PRIVACY_BASELINE.md`
8. `DELIVERY_ROADMAP.md`
