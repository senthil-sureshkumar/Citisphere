# CitiSphere implementation status

Updated: 10 October 2026

## Verified now

- Multi-company schema and tenant-filtered data access
- Opaque cookie sessions and role/scope guards
- Employee, HR, and department executive access
- Tenant-scoped invitations with individual creation, real CSV file upload, department-code resolution, preview, duplicate checking, downloadable template, expiry, resend throttling, revocation, audit history, and delivery state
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
- India-ready payroll preparation with itemized HRA, special allowance, bonus, loss of pay, provident fund, ESIC, professional tax and TDS; payroll preparation and executive approval remain separated
- Protected employee PAN, UAN, ESIC, tax-regime and bank-summary records with HR-only maintenance, masked self-service display, change history and audit evidence
- Governed Indian establishment settings for legal name, registered state, CIN, PAN, TAN, EPFO and ESIC identifiers, with masking outside People Operations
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
- Backup SHA-256 manifests, local retention, daily Task Scheduler setup, and a non-destructive isolated database restore drill
- Protected Prometheus metrics, structured failure responses, request correlation, optional Prometheus/Grafana monitoring, and actionable baseline alerts
- Automated role acceptance smoke tests, load thresholds, formal employee/HR/executive UAT scenarios, an alpha release gate, a threat model, and a privacy-review workbook
- GitHub dependency auditing, CodeQL, secret scanning, Trivy scanning, Dependabot, and verified non-publishing alpha container builds
- Installable alpha web metadata plus consistent loading and recoverable route-error states
- Recoverable tenant retirement with exact-slug confirmation, a recorded operator and reason, session revocation, and a 30-day purge schedule
- Explicit separation of demo data from authenticated workspaces; live-session failures now stop at a recoverable error instead of silently opening sample records
- A reproducible release gate covering frozen install, lint, type checks, tests, production builds, vulnerability audit, Compose validation, runtime health, backup, isolated restore, load thresholds and role-access checks
- Current automated evidence: 26 unit suites / 139 tests, 12 database-backed tenant/scope E2E tests, and 103 guarded route checks. Earlier environment-specific restore and load figures must be regenerated for the final deployed staging candidate.
- Production dependency audit with no known vulnerabilities after resolving Nodemailer 9.1.1 and Multer 2.3.0
- Launch governance templates for product, security, privacy, three-role UAT, penetration testing, restore evidence and incident-response exercises

## Infrastructure gate

The Docker Compose stack contains PostgreSQL, Redis, API, web, worker, and Mailpit services. Mailpit receives real application emails locally. Production requires a transactional SMTP provider and S3-compatible object storage. All committed Prisma migrations must be applied before starting the new API build.

The source is now tracked in a local Git repository on `main`. Initial baseline commit: `a21c889`.

## Still required before public production

- Enterprise SSO (OIDC/SAML), identity-provider lifecycle management, and risk-based authentication beyond the delivered email verification and lockout controls; this remains an external-provider beta gate
- Independent penetration testing and formal human security/privacy approval; automated dependency scanning, the privacy-review workbook and the threat model are delivered
- Payment-provider billing synchronization and expanded subscription entitlement enforcement
- Advanced compensation/cost modelling, predictive forecasting, scheduled report delivery, and AI recommendations. Persisted explainable insights, scenario modelling, workforce planning, recruitment demand, and the confirmed Job Opening handoff are delivered without automated employment decisions.
- Provisioning the real staging/production environments, external alert destinations, encrypted off-site backup ownership, and organization-specific load baselines
- Decomposition of the remaining large workspace and stylesheet into smaller feature modules and design-system primitives
- Deeper domain workflows and external integrations beyond the delivered connected foundation

Tenancy is enforced in application authorization and organization-scoped Prisma queries; PostgreSQL row-level security is not implemented. Historical analytics are limited to effective-dated workforce facts and records captured by CitiSphere, so the system does not invent history from before those records existed. Payroll is an internal preparation/approval workflow and does not integrate with banks, accounting packages, tax filing systems, or external payroll providers.

Do not describe this repository as a general-availability CitiSphere product yet. It is `0.2.0-alpha.1`: a production-oriented Core HR and employee-lifecycle build prepared for controlled staging and role-based acceptance. Authentication, authorization, invitation delivery, tenant provisioning, recruitment, lifecycle, time, leave, payroll, benefits, engagement, reporting, email operations, and every authenticated navigation destination are connected to guarded APIs. Human UAT, independent security/privacy approval, real provider configuration, and enterprise SSO certification remain external release gates. The public product demo intentionally remains sample data.
