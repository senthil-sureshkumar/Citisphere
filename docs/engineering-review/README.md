# CitiSphere engineering review

Latest review: 2026-11-06. This directory is the current engineering record. Older documents such as `IMPLEMENTATION_STATUS.md` and `TECHNICAL_RELEASE_EVIDENCE.md` are dated snapshots.

## Status

- **Level:** controlled alpha, suitable for demonstration with fictional data, not real employee data.
- **Score:** about 2.7 out of 5, up from about 2.0. See the scorecard for the rubric and limits.
- **Tests:** 210 unit tests and 90 real-database E2E tests pass, with E2E passing 3 consecutive runs (latest gate: live engagement results session, see the verification report).
- **Dependencies:** `pnpm audit --prod` reports no known vulnerabilities.
- **Not verified:** the web app in a browser, the worker at runtime, real SMTP, Docker images, and hosted deployment.
- **Commits:** none. All changes are in the working tree.

## Contents

| File                                                 | Purpose                                     |
| ---------------------------------------------------- | ------------------------------------------- |
| [ARCHITECTURE_AUDIT.md](./ARCHITECTURE_AUDIT.md)     | The system as it actually is                |
| [VERIFICATION_REPORT.md](./VERIFICATION_REPORT.md)   | Commands run, results, and what was not run |
| [SECURITY_REVIEW.md](./SECURITY_REVIEW.md)           | Findings, fixes and policy decisions        |
| [PRODUCT_GAP_ANALYSIS.md](./PRODUCT_GAP_ANALYSIS.md) | Documents compared with the repository      |
| [MATURITY_SCORECARD.md](./MATURITY_SCORECARD.md)     | Rubric and scores                           |
| [PRIORITIZED_BACKLOG.md](./PRIORITIZED_BACKLOG.md)   | Open work, ranked                           |
| [IMPLEMENTATION_LOG.md](./IMPLEMENTATION_LOG.md)     | What changed in this review                 |
| [NEXT_STEPS.md](./NEXT_STEPS.md)                     | Decisions needed and how to continue safely |
| [PROJECT_HANDOFF.md](./PROJECT_HANDOFF.md)           | Full context handoff for a new session      |
| [RESUME_INSTRUCTIONS.md](./RESUME_INSTRUCTIONS.md)   | Exact sequence to resume safely             |

## Reproduce

```powershell
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm audit --prod
pnpm build
```

For E2E, migration and role checks with a disposable database, see [NEXT_STEPS.md](./NEXT_STEPS.md).
