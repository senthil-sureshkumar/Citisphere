# CitiSphere â€” Project review and corrected overview (2026-11-09)

A single readable picture of the project, plus the errors found while checking the docs against the code. It does not replace the nine engineering-review reports or `PROJECT_HANDOFF.md`; it corrects and summarizes them. No application behaviour is described here that was not checked.

**Evidence labels.** _Verified now_ = checked in this session against files or by running a command. _Reported_ = stated in an earlier report, not re-run. _Not verified_ = no check exists.

---

## 1. What CitiSphere is

A multi-tenant **workforce decision system**, not a general HRMS. The product's one idea is a traceable chain:

`Evidence -> Insight -> Scenario -> Workforce Plan -> Approval -> Recruitment Demand -> Job Opening -> Hire -> Measured outcome`

Everything else (leave, payroll preparation, goals, documents, engagement pulses) supports that chain or makes the demo credible.

- Roles: `EMPLOYEE`, `HR`, `EXECUTIVE`. Scopes: `SELF`, `DEPARTMENT`, `ORGANIZATION`.
- Stack (_verified now_ from `package.json`): pnpm 11.19, Node >= 22.18, NestJS 11 + Prisma 7 + PostgreSQL 17, Next.js 16.4.5 (client-rendered, proxied through `/api/citisphere`), a worker for the email outbox.
- Maturity: controlled alpha, about 2.7 / 5. Fine for fictional demo data. **Not ready for real employee data.**

## 2. What is true right now (verified now)

| Item                    | Result                                                                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Branch                  | `main`, HEAD `ff81e31`                                                                                                                                                                      |
| Uncommitted paths       | 76 in `git status --short` (the handoff said 67; this session's auth changes and the review docs account for the difference). Nothing committed                                             |
| Migrations              | 27 directories, newest `202611060001_normalize_constraint_names` (untracked, not applied to the demo DB)                                                                                    |
| API unit tests          | 29 suites, 212 tests pass (210 reported + 2 added this session)                                                                                                                             |
| API typecheck           | passes                                                                                                                                                                                      |
| Prettier                | passes for the files touched this session                                                                                                                                                   |
| E2E                     | 4 suites, 94 tests pass, three runs in a row on a disposable PostgreSQL 17 (90 reported + 4 added this session). The static `it(` count is 82 because table-driven tests expand at run time |
| Playwright / browser UI | none exist; the frontend has no automated tests                                                                                                                                             |

## 3. Work done this session (auth, uncommitted)

User enumeration (backlog item 6) is fixed in `apps/api/src/auth/auth.service.ts`:

- One login message for unknown org, unknown user, wrong password, suspended user, no password, and locked account.
- Every login spends one Argon2 verification (a dummy hash for unknown accounts), so timing no longer separates real from unknown accounts. _Timing not measured._
- Guesses on a locked account no longer extend the lock or count toward the next one.
- Password-reset OTP requests for unknown accounts return a **self-verifying decoy token** (same length and alphabet as a real one, HMAC-signed with `PLATFORM_TOKEN_SECRET`, or a per-process key if unset). Resending a decoy now behaves like a real challenge: 429 inside 60 s, 401 after 10 minutes, single use. Random tokens still get 401.
- Tests: 4 new E2E tests in `test/auth-otp.e2e.ts` (**not yet run**), 2 new unit tests (pass).

Limits: the "decoy already used" memory is in-process, so it is per-instance; `forgotPassword` still returns `resetUrl` outside production for real accounts only (dev/test difference, not a production leak).

## 4. Errors and mishaps found

### 4.1 Documentation contradictions (the docs folder)

| #   | Where                                                               | Problem                                                                                                                                                                                                                                                  | Fix                                                                                                                 |
| --- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| D1  | `docs/IMPLEMENTATION_STATUS.md` line 58                             | Says 139 unit tests, 12 E2E, 103 route checks. Current reported figures are 210, 90 and 106.                                                                                                                                                             | Mark the file "historical" or update the numbers.                                                                   |
| D2  | `docs/TECHNICAL_RELEASE_EVIDENCE.md`                                | Says 17 suites / 43 tests and 12 migrations. Far out of date.                                                                                                                                                                                            | Same as D1. CLAUDE.md already warns these are stale; the files themselves do not.                                   |
| D3  | `PROJECT_OVERVIEW.md`                                               | Describes a "Redis-backed worker" and a "Department Head" role. In code, Redis/BullMQ is optional (`BULLMQ_ENABLED`) and the outbox poller does the delivery; the role model has no Department Head.                                                     | Reword: outbox poller is primary; Redis is optional.                                                                |
| D4  | `docs/DEMO_ACCOUNTS.md`, `docs/PRODUCT_WORKFLOW.md`                 | Use "HOD" and "CEO" as authority labels, while CLAUDE.md and the handoff say there are no CEO/HOD roles.                                                                                                                                                 | Say "Department Executive" and "Organization Executive"; keep HOD only as a plain-language alias once.              |
| D5  | `PROJECT_HANDOFF.md` header vs section 8                            | Header says 90 E2E tests in 4 suites; section 8 table says 71 in 3 suites.                                                                                                                                                                               | The header is the newer number. Update the table.                                                                   |
| D6  | Test counts                                                         | A static count of `it(` in the four E2E files gives 82 (20 + 30 + 17 + 15), against a claimed 90. The handoff already notes a similar gap for unit tests (195 static vs 210 run). Table-driven tests probably explain it, but this is **not confirmed**. | Run `pnpm test:e2e -- --listTests`/`--verbose` once and record the real number.                                     |
| D7  | `CLAUDE.md` says "~67 uncommitted paths"                            | Now 76. Harmless but it makes "what changed" harder to audit.                                                                                                                                                                                            | Commit in chunks (Step 0 of the plan), then update.                                                                 |
| D8  | `docs/Pasted text (2).txt`, `docs/Pasted text(20261106-094130).txt` | The two source briefs have spaces and parentheses in their file names, which break many shell scripts and are awkward to link.                                                                                                                           | Rename to `LEARNING_GUIDE.md` and `PRODUCT_EXPANSION_BRIEF.md` (user's call; CLAUDE.md links them by current name). |
| D9  | Docs are spread over three places                                   | Root (`README`, `PROJECT_OVERVIEW`, `PRODUCT_MASTER_PLAN`), `docs/` (25 files), `docs/engineering-review/` (11 files), plus 7 `.docx` in `product-pack/`. Readers cannot tell which is current.                                                          | Keep one index. The engineering-review README is the nearest to that; link from root README.                        |

### 4.2 Code and configuration findings

| #   | Severity | Finding                                                                                                                                                                                                                                                                                                                                                                             | Where                                                    |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| C1  | P2       | **CSRF protection and `Secure` cookies depend on `NODE_ENV === 'production'` exactly.** Any other value (for example `staging`) disables the origin check and sends cookies without `Secure`. A hosted pre-production environment is unprotected.                                                                                                                                   | `auth/csrf.guard.ts:8`, `auth/auth.controller.ts:26,143` |
| C2  | P2       | Swagger UI is enabled whenever `NODE_ENV !== 'production'`. Same root cause as C1: a staging deploy publishes the full API map.                                                                                                                                                                                                                                                     | `main.ts:60`                                             |
| C3  | P2       | `express.json({ limit: '35mb' })` applies before authentication to every route. Already tracked in the backlog; confirmed still present.                                                                                                                                                                                                                                            | `main.ts:19`                                             |
| C4  | P3       | Several writes use `where: { id }` only, after an earlier tenant-scoped read: `people.service.ts:319`, `workforce.service.ts:341,878`, `recruitment.service.ts:688`, `workforce-plans.service.ts:646,703,774`. Not a leak today (the prior read is scoped), but this is exactly the "one missed filter" risk behind invariant 1, and there are no composite tenant FKs to catch it. | listed files                                             |
| C5  | P3       | `pnpm lint` runs ESLint for `apps/web` only. API and worker have no lint script, and the CI `verify` job therefore does not lint ~9,500 lines of service code.                                                                                                                                                                                                                      | `apps/*/package.json`, `.github/workflows/ci.yml`        |
| C6  | P3       | Guard order is Throttler -> CSRF -> Session -> Role. The throttler runs before authentication and is in-memory and keyed by IP; with `TRUST_PROXY=true` it trusts exactly one proxy hop. Behind Vercel -> Render the client IP may be a shared proxy address. Already in the backlog; unverified.                                                                                   | `app.module.ts`, `main.ts:17`                            |
| C7  | P3       | Oversized files: `people.service.ts` (1,058 lines), `auth.service.ts` (about 1,000 after this session), `workforce.service.ts` (920). Authorization helpers are duplicated per service, the stated root cause of earlier Executive over-exposure.                                                                                                                                   | `apps/api/src`                                           |
| C8  | Info     | `tatus` (1.1 MB) is a tracked file containing a `git diff` dump of the repository, starting with `.prettierignore`. It is noise and also leaks code history shapes. Removal is the user's call.                                                                                                                                                                                     | repo root                                                |
| C9  | Info     | `docs/launch-approval.json` is correctly git-ignored and holds only `PENDING` placeholders. `.env`, `backups/` and `apps/api/dist` are ignored. No tracked secrets were found by file name (`.env.example` only).                                                                                                                                                                   | repo                                                     |

### 4.3 Things checked that held up

- Tenant scoping on id lookups: the id-only `findFirst`/`findUnique` calls in services all include `organizationId` from the session. The id-only calls listed in C4 are writes that follow a scoped read.
- Guard stack is registered globally in the right order; the session is reloaded per request, and suspended users, offboarded employees and suspended organizations are rejected immediately (`auth/session.guard.ts`).
- `EmailOutbox` is not touched by the changes made today; the invariants in CLAUDE.md were not weakened.

### 4.4 Fixed after this review: `NODE_ENV` exact-match (C1, C2, plus a wider scope)

The same `NODE_ENV === 'production'` test also decided whether activation, reset and invitation tokens are returned in API responses, whether the default platform-admin email and password apply, and whether secret, HTTPS and S3 checks run. On a deployment with `NODE_ENV=staging` all of those protections were off.

- New `apps/api/src/runtime-environment.ts`: `isProductionLike()` is false only for `development`, `test` or unset.
- Used by the CSRF guard, session cookies, Swagger/HSTS in `main.ts`, runtime configuration checks, engagement and platform secrets, the error filter, dev-only token returns (people, platform, recruitment, auth) and storage. The worker (SMTP TLS, certificate checks, Redis and SMTP requirements) uses the same rule inline.
- Tests written first: `runtime-environment.spec.ts` and extra `csrf.guard.spec.ts` cases failed before the change. Now 30 suites / 227 unit tests pass and the API and worker typecheck.
- Side effect to know: a hosted environment with an odd `NODE_ENV` will now need production settings (HTTPS `WEB_ORIGIN`, strong secrets, SMTP credentials, S3). That is intended. An unset `NODE_ENV` on a real server is still treated as development, so set it explicitly.
- E2E passes after the change (94 tests, three runs). Not verified: no API-level E2E exists yet for staging behaviour.

### 4.5 Browser walkthrough (2026-11-09, demo database, view only)

Signed in as `maya@` (HR) and `elena@` (Organization Executive) on the Next.js 16.4.5 app, running locally. No records were created. Aaron was not checked.

**Confirmed working:** landing page (no console errors), sign-in and sign-out at desktop width, HR overview, scenario calculation with its working shown, Workforce Plans register, the **Decision trace panel** (first browser confirmation), Executive overview with aggregate-only data, session cookie flow.

| #   | Severity | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1  | P2       | **Below about 1024 px wide the sidebar is drawn open but every control in it is covered by `main.workspace-shell`**: navigation, workspace switch and Sign out cannot be clicked (checked with `elementFromPoint`). Works at 1440 px. Tablet and small laptops are affected.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| B2  | P2       | **Department insights leaked into organization views (fixed, uncommitted).** The two "Low review completion" rows were one organization-level insight and one stale department-level insight (the fingerprint is `org:scope:type`; my first guess that the date window was in it was wrong). Organization-wide insight lists, plan evidence and scenario hiring-gap links had no `departmentId` filter, so department rows appeared as stale duplicates. They now use `departmentId: null` for organization scope. Tests written first (4 failed, now pass); 229 unit and 94 E2E tests pass. Open question: org-wide users no longer see department-level insights in that list; a labelled department breakdown would be the proper way to show them. |
| B3  | P2       | **Unreconciled numbers on the Executive overview:** "Current headcount 24 / 16 active" beside "Latest headcount 16"; "Open demand 11" while the listed demands total 6 open and 1 fulfilled; "Joins / exits 9 / 1" for a range that starts before history is complete (complete from 2026-10-02). This is backlog items 3, 5, 14 and 15 made visible.                                                                                                                                                                                                                                                                                                                                                                                                  |
| B4  | P3       | Plan stat cards ("Baseline", "Target", "Signed gap") collapse to one letter per line at narrow width (layout bug, same cause family as B1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| B5  | P3       | Demo data contains scratch records: scenarios and plans named "SEN", "ws", "hy", "fghjk". A demo would look sloppy; clean up on the next reseed. Scenario baselines are from 2026-10-31.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| B6  | P3       | No Executive **decision queue**: the one submitted plan awaiting a decision appears only as a line in a list. Confirms the roadmap gap (item 1.1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| B7  | Info     | Landing page has no alpha disclosure, states "Privacy-first architecture" and "Auditable exports" as fact, and shows INR pricing tiers that nothing in the product enforces.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| B8  | Info     | Header briefly shows "maya / People Operations" before the real "Maya Bennett / Director of People" loads (placeholder flicker).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

Names such as Marcus Reed, Priya Nair, Aisha Khan and Meera Iyer appear in the Northstar owner dropdown. This is **not** a cross-tenant leak: the Northstar seed defines employees with those names (seed.ts lines 1423-1514), and the list has exactly 16 people.

## 5. Corrected maturity picture

| Area                      | State                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| Core decision chain (API) | Strong, tested with real PostgreSQL E2E (when run)                                            |
| Authorization             | Correct in tested paths, structurally fragile (duplicated helpers, app-level isolation)       |
| Auth and account safety   | Improved today; E2E for the change not yet run                                                |
| Frontend                  | No automated tests; error handling can blank the shell (`workspace.tsx`), not browser-tested  |
| Operations                | No tested backup/restore, no hosted deploy verified, CI `integration` job never run on GitHub |
| Docs                      | Broad, but several files are stale and contradict each other (section 4.1)                    |

## 6. Recommended next moves, in order

1. **Protect the work.** Commit in chunks on a branch such as `hardening/nov-2026` and push to a private repo (needs the user's approval; nothing is committed now).
2. **Start Docker Desktop and run the E2E suite three times** against the disposable Postgres from `CLAUDE.md`. This is the only way to confirm the user-enumeration fix and to settle D6.
3. **Fix C1 and C2 together**: make CSRF, `Secure` cookies and Swagger depend on an explicit flag or a "not development/test" check, not on the literal string `production`. Write the failing API test first (invariant 7).
4. Frontend error handling, then the Playwright test of the flagship flow.
5. Add an ESLint script for the API and worker (C5) so CI covers them.
6. Tidy the docs (D1-D9): mark stale files, fix wording, rename the two pasted briefs.
7. Continue the plan: workforce metric reconciliation, one policy layer, outcome review, decision queue.

## 7. Still unverified

Login timing; the web UI in a browser; worker at runtime; Nodemailer 10 against real SMTP; the CI `integration` job on GitHub; Docker image builds; hosted deployment and the client IP the throttler sees; backup and restore; accessibility; load.

## 8. Four product decisions still pending

Unchanged from `PROJECT_HANDOFF.md` section 14: plan-owner approval, backup offers beyond capacity, Executive people directory, openings without approved demand. Current behaviour is a placeholder, not policy.
