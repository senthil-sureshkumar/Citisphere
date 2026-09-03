# CitiSphere implementation status

Updated: 31 August 2026

## Verified now

- Multi-company schema and tenant-filtered data access
- Opaque cookie sessions and role/scope guards
- Employee, HR, and department executive access
- Employee invitation and single-use activation
- Durable invitation email outbox with retrying SMTP worker
- Employee directory and personal profile
- Daily attendance check-in, check-out, and recent history
- Leave balances, requests, decisions, notifications, and audit entries
- Permission-aware document metadata
- Onboarding and offboarding plans with task status management
- Recruitment openings, candidate records, and stage-managed applications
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

The Docker Compose stack contains PostgreSQL, Redis, API, web, and worker services. A real SMTP provider is optional locally but required for production invitation delivery. All committed Prisma migrations must be applied before starting the new API build.

The source is now tracked in a local Git repository on `main`. Initial baseline commit: `a21c889`.

## Still required before public production

- Encrypted object storage and signed upload/download URLs for document bytes
- MFA, enhanced session/device management, and SSO
- Rate limiting, CSRF protection validation, and security review
- Payment-provider billing synchronization and expanded subscription entitlement enforcement
- Advanced compensation, workforce planning, reports, and explainable intelligence releases
- CI/CD, staging, monitoring, alerting, backups, restore drills, and load testing

Do not describe this repository as the complete CitiSphere product yet. It is a production-oriented Core HR and employee lifecycle foundation with verified builds.
