# CitiSphere implementation status

Updated: 4 September 2026

## Verified now

- Multi-company schema and tenant-filtered data access
- Opaque cookie sessions and role/scope guards
- Employee, HR, and department executive access
- Tenant-scoped invitations with individual creation, CSV import, expiry, resend throttling, revocation, audit history, and delivery state
- Single-use activation, password recovery, password change, active-device review, and remote session revocation
- Durable invitation email outbox with retrying SMTP worker, interrupted-job recovery, and a local Mailpit inbox
- Live employee directory, detailed records, private contact self-service, and HR record maintenance
- Effective-dated, reason-backed employee change history and audit events
- Company identity/regional settings and live department, team, and location administration
- Safe organization-structure deletion that prevents removal of records still in use
- Daily attendance check-in, check-out, and recent history
- Leave balances, requests, decisions, notifications, and audit entries
- Live HR time administration with leave-policy configuration, company holidays, scoped attendance reporting, and employee cancellation
- Holiday-aware leave-day calculations that exclude weekends and tenant holidays
- Permission-aware document metadata
- Reusable onboarding and offboarding templates with relative due dates, activation controls, safe deletion, and task progress
- Recruitment openings, candidate records, and stage-managed applications
- Atomic offer-to-hire conversion that creates an invited account, employee record, role assignment, leave balances, activation email, and onboarding plan
- Connected BGO Pearl recruitment pipeline and lifecycle operations screens
- Performance goals, employee review cycles, courses, and enrollment progress
- Responsive BGO Pearl workspace
- Permission-aware global search and user-controlled session revocation
- Login/activation rate limiting and production origin enforcement
- Prisma generation, strict type checks, automated tests, and production builds
- Employee/HR service requests with priority, ownership, resolution notes, notifications, and audit events
- Controlled policy versions, publishing, employee notifications, and acknowledgement evidence
- Engagement pulse creation, anonymous one-response enforcement, and minimum-response analytics protection
- Persistent local document bytes, password recovery, platform tenant provisioning, subscriptions, and controlled payroll workflows

## Infrastructure gate

The Docker Compose stack contains PostgreSQL, Redis, API, web, worker, and Mailpit services. Mailpit receives real application emails locally; a transactional SMTP provider is required for production delivery. All committed Prisma migrations must be applied before starting the new API build.

The source is now tracked in a local Git repository on `main`. Initial baseline commit: `a21c889`.

## Still required before public production

- Encrypted object storage and signed upload/download URLs for document bytes
- MFA, SSO, and risk-based authentication
- Rate limiting, CSRF protection validation, and security review
- Payment-provider billing synchronization and expanded subscription entitlement enforcement
- Advanced compensation, workforce planning, reports, and explainable intelligence releases
- CI/CD, staging, monitoring, alerting, backups, restore drills, and load testing

Do not describe this repository as the complete CitiSphere product yet. It is a production-oriented Core HR and employee lifecycle foundation with verified builds.
