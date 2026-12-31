# CitiSphere technical release evidence

Verified locally on 9 September 2026 against the current working tree.

## Engineering gate

- Frozen dependency installation: passed.
- Lint: passed with zero warnings.
- Type checking: passed across API, web, worker and shared packages.
- Automated tests: 17 suites and 43 tests passed.
- Production API, web and worker builds: passed.
- Production dependency audit: no known vulnerabilities.
- Docker Compose validation and image builds: passed.
- Runtime health: API and web healthy; PostgreSQL, Redis and Mailpit healthy; worker running.
- Database state: 12 migrations present with no pending migrations.

## Security and resilience evidence

- Role acceptance: 94 allowed and denied route checks passed across Employee, HR and Executive scopes.
- Restore drill: 43 public tables restored into an isolated drill database and the drill database was removed afterward.
- Load smoke test: 2,000 requests, 0 failures, 0% error rate, p95 15.1 ms and p99 37.4 ms.
- Dependency remediation: Nodemailer 9.1.1 and Multer 2.3.0 resolve in the lockfile after security advisories were detected.
- Tenant retirement is recoverable: retirement suspends the organization, revokes sessions, records the operator/reason and schedules purge after 30 days. It does not immediately destroy tenant records.
- Authenticated API failures do not silently open protected sample data. The live workspace presents a recoverable connection error instead.

## Evidence boundary

This file records automated technical evidence only. It is not a substitute for human UAT sign-off, privacy approval, security-owner approval, an independent penetration test or an incident-response exercise. Record those approvals in the ignored `docs/launch-approval.json` and run `pnpm launch:verify` before handling real employee data.
