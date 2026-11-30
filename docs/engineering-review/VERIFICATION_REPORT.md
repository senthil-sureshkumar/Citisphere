# Verification report

Executed 2026-11-06 on Windows 11, Node 24.16.0, pnpm 11.19.0, Docker 29.8.0.

Database-backed checks used a disposable container, `citisphere-audit-pg` (PostgreSQL 17, in-memory storage, loopback port 55432). The local demo database was not written to. The only command run against it was the read-only `prisma migrate status`.

## Baseline, before any change

| Check                      | Command                                    | Result                                              |
| -------------------------- | ------------------------------------------ | --------------------------------------------------- |
| Install                    | `pnpm install --frozen-lockfile --offline` | Pass                                                |
| Format                     | `pnpm format:check`                        | Pass                                                |
| Lint                       | `pnpm lint`                                | Pass (web only; API and worker have no lint script) |
| Typecheck                  | `pnpm typecheck`                           | Pass                                                |
| Unit                       | `pnpm test`                                | Pass: 28 suites, 204 tests                          |
| E2E                        | `pnpm test:e2e`                            | **Fail: 36 of 40**                                  |
| Dependency audit           | `pnpm audit --prod`                        | **Fail: 37 advisories, 4 critical, 10 high**        |
| Build                      | `pnpm build`                               | Pass                                                |
| Migration status (demo DB) | `prisma migrate status`                    | Up to date, 26 migrations                           |
| Schema validity            | `prisma validate`                          | Valid                                               |

### Baseline E2E failures

All existed before this review's changes.

| Test                                            | Cause                                                                          | Reproducible            |
| ----------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------- |
| Department and Organization Executive scope (2) | Test data stamped with today's date but queried with a range ending 2026-10-31 | Always, after that date |
| HR scope (1)                                    | Cascade: depends on a plan ID set in the failed Department Executive test      | Always, with the above  |
| OTP login race (1)                              | Real race in the cooldown check                                                | Intermittent            |

### Evidence of defects

A new suite run against the unchanged code: 10 of 15 tests failed, including `expected 403 "Forbidden", got 201 "Created"` for self-approval. The log is not kept in the repository.

## Final, after all changes

| Check                       | Command                                                    | Result                          |
| --------------------------- | ---------------------------------------------------------- | ------------------------------- |
| Format                      | `pnpm format:check`                                        | Pass                            |
| Lint                        | `pnpm lint`                                                | Pass                            |
| Typecheck                   | `pnpm typecheck`                                           | Pass                            |
| Unit                        | `pnpm test`                                                | Pass: 29 suites, 210 tests      |
| E2E, three consecutive runs | `pnpm test:e2e` with `TEST_DATABASE_URL`                   | Pass 3 of 3: 3 suites, 71 tests |
| Dependency audit            | `pnpm audit --prod`                                        | Pass: no known vulnerabilities  |
| Build                       | `pnpm build`                                               | Pass                            |
| Migrations on an empty DB   | `prisma migrate deploy`                                    | Pass: 27 migrations             |
| Schema drift                | `prisma migrate diff --from-config-datasource --to-schema` | Pass: no difference             |
| Seed on an empty DB         | `prisma db seed`                                           | Pass                            |
| API runtime                 | `node dist/src/main.js`, then `GET /api/v1/ready`          | Ready, database ok              |
| Role acceptance             | `pnpm uat` against that API                                | Pass: 106 guarded routes        |
| Deployment configuration    | `verify-deployment-config.ps1`                             | Pass                            |

Unit-suite logs show three `ERROR` lines from `EmailDeliveryService`. These are expected: the tests deliberately simulate delivery and database failures.

An intermediate run found one flaky E2E failure in 1 of 3 runs, because a first fix to the OTP race was incomplete. That was corrected, and the three runs above came after the correction.

## Resume session, 2026-11-06

Same machine and disposable PostgreSQL 17 container (`citisphere-audit-pg`, loopback port 55432). The demo database was not touched.

### Baseline on resuming

Branch `main`, HEAD `ff81e31`, 68 `git status --short` entries, as expected.

| Check                    | Command                                  | Result                                       |
| ------------------------ | ---------------------------------------- | -------------------------------------------- |
| Install                  | `pnpm install --frozen-lockfile`         | Pass                                         |
| Format                   | `pnpm format:check`                      | **Fail:** `PROJECT_HANDOFF.md` not formatted |
| Lint                     | `pnpm lint`                              | Pass (web only)                              |
| Typecheck                | `pnpm typecheck`                         | Pass                                         |
| Unit                     | `pnpm test`                              | Pass: 29 suites, 210 tests                   |
| Dependency audit         | `pnpm audit --prod`                      | Pass: no known vulnerabilities               |
| Build                    | `pnpm build`                             | Pass                                         |
| Deployment configuration | `pnpm deploy:verify`                     | Pass                                         |
| E2E                      | `pnpm test:e2e` with `TEST_DATABASE_URL` | Pass: 3 suites, 71 tests                     |

The format failure was in documentation only, and was fixed by formatting that one file.

### Engagement anonymity fix

Before the fix, `test/engagement-anonymity.e2e.ts` failed 6 of 7 tests. One failure was a wrong expected value in the test itself (3 instead of 3.13) and was corrected. The attack reproduced: a Department Executive's range ending before the sixth response returned `responseCount: 5, averageScore: 4`.

### Final gate

| Check                       | Result                          |
| --------------------------- | ------------------------------- |
| Install, format, lint       | Pass                            |
| Typecheck, build            | Pass                            |
| Unit                        | Pass: 29 suites, 210 tests      |
| Dependency audit            | Pass: no known vulnerabilities  |
| Deployment configuration    | Pass                            |
| E2E, three consecutive runs | Pass 3 of 3: 4 suites, 78 tests |

**Not run in this session:** `prisma migrate deploy` and drift (no schema change), seed, `pnpm uat`, and everything under "Not verified" below. The web interface was type-checked and built only, so the reworded methodology text and the empty engagement trend have **not been verified in a browser**.

## Live engagement results session, 2026-11-06

Same machine and disposable container. The demo database was not touched. Starting state: branch `main`, HEAD `ff81e31`, 72 status entries.

Before the fix, 9 of 19 tests in `test/engagement-anonymity.e2e.ts` failed; the three viewers received `average`, `distribution` and `comments` on an open pulse. One of those failures also exposed a flaw in the test itself: respondent accounts created between snapshots changed the headcount in the CSV. Accounts are now created first.

### Final gate

| Check                       | Command                                  | Result                          |
| --------------------------- | ---------------------------------------- | ------------------------------- |
| Install                     | `pnpm install --frozen-lockfile`         | Pass                            |
| Format                      | `pnpm format:check`                      | Pass                            |
| Lint                        | `pnpm lint`                              | Pass (web only)                 |
| Typecheck                   | `pnpm typecheck`                         | Pass                            |
| Unit                        | `pnpm test`                              | Pass: 29 suites, 210 tests      |
| Dependency audit            | `pnpm audit --prod`                      | Pass: no known vulnerabilities  |
| Build                       | `pnpm build`                             | Pass                            |
| Deployment configuration    | `pnpm deploy:verify`                     | Pass                            |
| E2E, three consecutive runs | `pnpm test:e2e` with `TEST_DATABASE_URL` | Pass 3 of 3: 4 suites, 90 tests |

### Disposable API, built code, new empty database

| Check                   | Result                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `prisma migrate deploy` | Pass: 27 migrations                                                                                           |
| Schema drift            | Pass: no difference                                                                                           |
| `prisma db seed`, twice | Pass, and no duplicates: 3 pulses holding 3, 6 and 12 responses after the second run                          |
| `pnpm uat`              | Pass: 106 guarded routes                                                                                      |
| Seeded trend            | `elena@` and `aaron@northstar.local` both get "Release readiness check-in", n=6, average 3.83                 |
| Seeded open pulse       | `HIDDEN_UNTIL_CLOSED` for both: count 12 for `elena@`, 0 for `aaron@` (its seed responses have no department) |

### Review of edited test files

- **This session, `engagement.service.spec.ts`:** two added `status: 'CLOSED'` fixture lines. No assertion changed.
- **Previous session, `insights.service.spec.ts`:** fixtures only, moving dates from responses to `closesAt`. No assertion changed.
- **`organizational-scope.e2e.ts`:** the shared pulse is now closed with fixed dates, and response timestamps are fixed. The other change is from the first review: a self-approval step that now must return 403, followed by approval from an independent Executive. That is stricter. No assertion was removed.
- **All tracked test files against HEAD:** the assertion lines removed were `service.runs` (now async, same exception), two `update` not-called checks (now `updateMany`), and the Executive goals expectation in `talent.service.spec.ts` (now limited to self, which is stricter). The expected text of one email retry error also changed. None was loosened.

**Not verified:** the Engagement screens and seeded trend in a browser, worker, SMTP, Docker images, hosted deployment, and the CI job on GitHub.

## Mandatory scenarios

| Scenario                             | Verification                                                      |
| ------------------------------------ | ----------------------------------------------------------------- |
| Employee SELF access                 | E2E `organizational-scope`                                        |
| HR organization scope                | E2E `organizational-scope`                                        |
| Department Executive isolation       | E2E `organizational-scope`, `decision-governance`                 |
| Organization Executive access        | E2E `organizational-scope`, `decision-governance`                 |
| Cross-tenant denial                  | E2E `organizational-scope`                                        |
| Personal workspace containment       | E2E; the UI change is not browser-tested                          |
| Tenant suspension and sessions       | Unit (`session.guard.spec`) and static review; no E2E             |
| Offboarded account restrictions      | Unit and E2E `auth-otp`                                           |
| Historical headcount and movements   | E2E and unit                                                      |
| Incomplete history handling          | E2E: range before history, unverifiable outcome                   |
| Insight deduplication and resolution | Unit and E2E                                                      |
| Scenario calculation                 | Unit and E2E                                                      |
| Plan approval transitions            | E2E                                                               |
| Self-approval prevention             | E2E: author, editor, submitter, dual role                         |
| Demand only from approved plans      | E2E, including concurrent creation                                |
| Candidate PII protection             | E2E                                                               |
| Recruitment capacity limits          | E2E: offers and hires                                             |
| Concurrent candidate conversion      | E2E: different candidates and the same application                |
| Atomic employee provisioning         | E2E: no partial records after a lost race                         |
| Durable email outbox                 | Unit with a mocked database; **no real-SMTP or worker test**      |
| Audit-log generation                 | E2E for plan actions; other domains by unit test or static review |

## Slice 1 (2026-11-25): what was and was not run

| Check                                                                                         | Result                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`                                                                           | Passed                                                                                                                                                                                                                                        |
| `pnpm lint` (`eslint . --max-warnings=0`, apps/web)                                           | Passed                                                                                                                                                                                                                                        |
| `pnpm typecheck` (api, contracts, worker, web)                                                | Passed                                                                                                                                                                                                                                        |
| `pnpm test` (API unit)                                                                        | Passed: 33 suites, 245 tests                                                                                                                                                                                                                  |
| `pnpm build`                                                                                  | pass on the project machine (`next build`, api, worker)                                                                                                                                                                                       |
| `pnpm audit --prod`                                                                           | **Failed: 1 high.** `effect` <=3.22.0 (ReDoS, GHSA-7589-6fvf-x4pw) via `@prisma/client > prisma > @prisma/config`. Not introduced by this slice: no dependency was changed. Needs an upgrade or override, which was not made without approval |
| `pnpm test:e2e` (API, three times, disposable Postgres 16 in Docker)                          | Passed all three runs: 6 suites, 114 tests each (about 36 to 43 s)                                                                                                                                                                            |
| Browser Playwright (`pnpm --filter @citisphere/web test:e2e`, Chrome, disposable Postgres 16) | **140 of 140 passed** on the clean full run. (An earlier run had 2 test-side failures, fixed: my new spec matched two `role=alert` elements, and the existing palette spec asserted the old colours.)                                         |
| Real browser, by eye, at 390/700/1024/1440 as maya@ and elena@                                | **Not verified.** Automated axe runs at 1440, 820 and 390 passed for HR, Executive and Employee pages; sidebar spec passed at 700, 1024 and 1440                                                                                              |
| Contrast of every mapped text pair (WCAG formula, script)                                     | Passed; lowest is success text on its fill at 4.59:1                                                                                                                                                                                          |

## Not verified

- The web interface in a browser, including the decision trace panel, session-expiry redirect, and the upgraded Next.js at runtime. It was type-checked and built only.
- `apps/worker` at runtime. It was type-checked and reviewed only; its changes have no automated test.
- Nodemailer 10 against a real SMTP server. The major upgrade is covered only by mocked-transport tests.
- The new CI job, which has not run on GitHub.
- Docker image builds, hosted deployment, backup and restore, and load.
- Accessibility with assistive technology.

## Slice 1 follow-up and write actions (2026-11-26)

Run in a Linux copy of the repository with a real PostgreSQL (embedded, port 5433). The browser suite could not run there (no browser can be downloaded), so it is still to be run on the project machine.

| Check                                                                   | Result                                                                                                                                                                                                              |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install` (updated lockfile)                                       | pass; lockfile copied back to the repository                                                                                                                                                                        |
| `pnpm audit --prod`                                                     | pass: no known vulnerabilities (`effect` override)                                                                                                                                                                  |
| `pnpm format:check`                                                     | pass                                                                                                                                                                                                                |
| `pnpm lint`                                                             | pass, zero warnings                                                                                                                                                                                                 |
| `pnpm typecheck` (api, worker, web, contracts)                          | pass                                                                                                                                                                                                                |
| `pnpm test` (API unit)                                                  | 245 of 245                                                                                                                                                                                                          |
| `pnpm test:e2e` (API, real PostgreSQL)                                  | 114 of 114                                                                                                                                                                                                          |
| `pnpm build`                                                            | pass on the project machine (`next build`, api, worker)                                                                                                                                                             |
| Browser e2e on the project machine (real Chrome, disposable PostgreSQL) | 15 of 15 (2026-11-27, single-workspace suite: `workspace.spec.ts`, `classic-accessibility.spec.ts`, `document-upload.spec.ts`). The earlier 174-test run covered the removed `/app` interface and no longer applies |
