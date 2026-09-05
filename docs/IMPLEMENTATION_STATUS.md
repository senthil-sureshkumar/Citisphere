# CitiSphere implementation status

Updated: 5 September 2026

## Verified now

- Multi-company schema and tenant-filtered data access
- Opaque cookie sessions and role/scope guards
- Employee, HR, and department executive access
- Tenant-scoped invitations with individual creation, CSV import, expiry, resend throttling, revocation, audit history, and delivery state
- Single-use activation, password recovery, password change, active-device review, and remote session revocation
- Durable production email outbox for invitations, password resets, sign-in verification and security notices, with exponential retries, interrupted-job recovery, HR delivery operations, SMTP verification, and a local Mailpit inbox
- Optional email sign-in verification, brute-force lockout, device/session management, and security audit events
- S3-compatible production document storage with presigned downloads and server-side encryption; local storage remains available for Docker development
- Live benefit plans and employee enrollments, plus scope-aware workforce insights and CSV reporting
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
- Enterprise UI audit pass: calmer BGO Pearl surfaces, stronger typography, consistent focus states, larger controls, responsive shell rules, and reduced decorative motion
- Accessible skip navigation, current-page navigation state, associated login labels, live status announcements, and branded not-found handling
- Production metadata, canonical URL support, crawler policy, sitemap, generated application icon, CSP, HSTS, clickjacking protection, referrer policy, and restrictive browser permissions
- Production startup validation for database, allowed origins, platform token, and engagement anonymity secrets
- A working ESLint 9 / Next.js 16 configuration with zero warnings, alongside strict TypeScript checks
- Clear distinction between API-connected workflows, unavailable live data, and local preview-only modules
- Separate liveness and database-readiness probes, web-container health checks, request correlation IDs, and automatic container restart policies
- GitHub Actions verification for dependency installation, generation, linting, type checks, tests, production builds, and Compose validation
- Paired PostgreSQL and document-storage backup/restore scripts with an explicit destructive-restore confirmation gate

## Infrastructure gate

The Docker Compose stack contains PostgreSQL, Redis, API, web, worker, and Mailpit services. Mailpit receives real application emails locally. Production requires a transactional SMTP provider and S3-compatible object storage. All committed Prisma migrations must be applied before starting the new API build.

The source is now tracked in a local Git repository on `main`. Initial baseline commit: `a21c889`.

## Still required before public production

- Enterprise SSO (OIDC/SAML), identity-provider lifecycle management, and risk-based authentication beyond the delivered email verification and lockout controls
- Independent penetration testing, dependency scanning, privacy review, and formal threat modelling
- Payment-provider billing synchronization and expanded subscription entitlement enforcement
- Advanced compensation planning, persisted scenario modelling, scheduled report delivery, and explainable intelligence beyond the delivered live workforce baseline and CSV export
- Staging promotion, external monitoring/alerting, scheduled off-site backups, restore drills, and load testing
- Decomposition of the remaining prototype-derived single-file workspace and stylesheet into smaller feature modules and design-system primitives
- Deeper domain workflows and external integrations beyond the delivered connected foundation

Do not describe this repository as the complete CitiSphere product yet. It is a production-oriented Core HR and employee lifecycle foundation with verified builds. Authentication, authorization, invitation delivery, tenant provisioning, recruitment, lifecycle, time, leave, payroll, benefits, engagement, reporting, email operations, and every authenticated navigation destination are now connected to guarded APIs. The public product demo intentionally remains sample data.
