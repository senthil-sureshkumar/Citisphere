# CitiSphere — Project handoff

Written 2026-11-06 (IST) at the end of the engineering review, for any future Claude Code session or human. Counts in sections 8 and 9 are as of that handoff; later sessions raised E2E to 90 tests in 4 suites and the tree to 75 entries (see VERIFICATION_REPORT). Nothing in this file changes application behaviour. Read `CLAUDE.md` first, then this file, then `RESUME_INSTRUCTIONS.md`.

**How to read evidence labels.** _Reported_ = stated in a review report written earlier on 2026-11-06 and not re-executed during this handoff. _Corroborated_ = reported, and a cheap static check during this handoff agreed. _Verified now_ = checked directly during this handoff. _Not verified_ = no check exists.

Existing detail is linked, not copied: [README](./README.md) · [ARCHITECTURE_AUDIT](./ARCHITECTURE_AUDIT.md) · [SECURITY_REVIEW](./SECURITY_REVIEW.md) · [VERIFICATION_REPORT](./VERIFICATION_REPORT.md) · [PRODUCT_GAP_ANALYSIS](./PRODUCT_GAP_ANALYSIS.md) · [MATURITY_SCORECARD](./MATURITY_SCORECARD.md) · [PRIORITIZED_BACKLOG](./PRIORITIZED_BACKLOG.md) · [IMPLEMENTATION_LOG](./IMPLEMENTATION_LOG.md) · [NEXT_STEPS](./NEXT_STEPS.md)

---

## 1. Product vision and boundaries

CitiSphere is a multi-tenant **workforce decision system**: it shows why a staffing decision is needed, who approved it, how it was executed and whether it solved the original problem. The product direction (from `docs/Pasted text(20261106-094130).txt`) is to deepen one chain rather than add unrelated HR features:

`Operational evidence -> Explainable condition -> Human-reviewed scenario -> Governed workforce plan -> Approved recruitment demand -> Hiring execution -> Measured workforce outcome`

Boundaries that should hold:

- Insights are deterministic and carry their evidence. No opaque employee scores or hidden "risk" ratings. Suggested actions are recommendations; the system never chooses.
- Roles are `EMPLOYEE`, `HR`, `EXECUTIVE`; scopes are `SELF`, `DEPARTMENT`, `ORGANIZATION`. No CEO/HOD/HR_ADMIN roles (see Learning Guide, Part III).
- Executives decide on aggregates; individual records are HR or self only.
- Unknown is reported as unknown, never as zero or "cleared".
- Out of scope until the backlog above P4 is done: SSO, billing/entitlements, approval delegation, assumption registers, training/redeployment decision types.

## 2. Verified implemented features

Source of truth for breadth: `README.md` (root) feature list and `docs/FEATURE_GUIDE.md`; the engineering review treats them as broadly accurate except where [PRODUCT_GAP_ANALYSIS](./PRODUCT_GAP_ANALYSIS.md) marks a claim outdated. Highlights confirmed by tests or code tracing:

- Tenant-aware cookie sessions reloaded per request (suspension, offboarding and role changes take effect immediately); optional email OTP; lockout; invitations; password reset.
- Effective-dated `EmployeeWorkforceFact` history, headcount/joins/exits/movements with honest coverage.
- Six deterministic insight rules with fingerprint dedupe and OPEN/RESOLVED lifecycle.
- Versioned scenarios with version compare; workforce plans (DRAFT -> SUBMITTED -> APPROVED/REJECTED, ARCHIVED).
- Recruitment demand (one per approved positive-gap plan), job openings, applications, atomic candidate-to-employee conversion with invitation and onboarding.
- **Decision trace** `GET /workforce-plans/:id/trace` (new this review): evidence, scenario, decision, demand, opening, hiring counts, and planned-vs-actual outcome (`NOT_APPROVED`, `UNVERIFIED`, `IN_PROGRESS`, `TARGET_MET`, `GAP_REMAINING`, plus `reviewDue`). Shown as a Decision trace panel on plan detail (UI **not browser-tested**).
- Durable email outbox (API embedded poller and `apps/worker`), audit log, payroll preparation/approval, leave, attendance, documents (local or S3), goals/reviews/learning, policies, service desk, engagement pulses, platform-operator provisioning, subscription records.

## 3. Current architecture and data flow

Full detail: [ARCHITECTURE_AUDIT](./ARCHITECTURE_AUDIT.md). Summary:

```text
Browser -> Next.js rewrite /api/citisphere -> NestJS /api/v1
  Guards: Throttler -> CSRF origin (prod only) -> Session -> Role (coarse)
  ValidationPipe -> Controller -> Service (real scope enforcement) -> Prisma -> PostgreSQL
```

- Scope enforcement lives in services via `auth/organization-scope.ts` and per-service helpers (`isHr`, `scopedEmployee`, `employeeScope`, `departmentScope`). This duplication is the root cause of the Executive over-exposure found in the review.
- No row-level security. Only `EmployeeWorkforceFact.employee` has a tenant-composite FK.
- Facts are full-state snapshots; latest `effectiveAt` wins, so ordering is critical (out-of-order changes are now rejected).
- Email: `EmailOutbox` claimed with `FOR UPDATE SKIP LOCKED`, 10-minute stale lease. Rendering is duplicated in API and worker. Redis/BullMQ is not part of delivery.
- Platform operators use a separate HMAC token and env-based identity.

Repository: `apps/api`, `apps/web`, `apps/worker`, `packages/contracts`, `packages/ui`, `infrastructure/`, `docs/`.

## 4. Audit findings (complete)

Authoritative, itemized lists are in [SECURITY_REVIEW](./SECURITY_REVIEW.md) (fixed and open findings), [ARCHITECTURE_AUDIT](./ARCHITECTURE_AUDIT.md) (strengths/weaknesses) and [PRODUCT_GAP_ANALYSIS](./PRODUCT_GAP_ANALYSIS.md) (docs vs reality). Headlines:

- No cross-tenant read or write path found; serious findings were over-exposure **inside** a tenant plus governance gaps.
- Documentation had overstated reality: "no known P0/P1/P2 defects", "no known vulnerabilities", "40 E2E pass", Executive "aggregate only" were all wrong at baseline.
- Baseline E2E was 36/40 (expired date-dependent test, one cascade, one real OTP race). Baseline audit had 37 production advisories (4 critical, 10 high), including Next.js RCE-class issues.
- A new governance suite run against unchanged code failed 10 of 15 tests (log not kept).
- Frontend has no automated tests; workspace error handling is fragile; accessibility never audited.

## 5. Significant fixes already made (all uncommitted)

Itemized in [IMPLEMENTATION_LOG](./IMPLEMENTATION_LOG.md), Batches 1-6. Condensed:

1. **Decision-chain integrity:** self-approval blocked for author/editor/submitter; status-predicated edits; archive blocked with open demand; Serializable recruitment transitions; offers reserve seats; serialization failures map to 409 (`prisma/prisma-errors.ts`).
2. **Access matches the matrix:** Executives lose individual pay, reviews, goals, leave, attendance, lifecycle, assets, expenses, work items, document search; `taxRegime` hidden from non-HR; personal workspace `scope=mine`; `auth/independent-decision.ts` (`assertIndependentDecision`, `assertHrContinuity`); payroll preparer cannot approve.
3. **Workforce evidence honesty:** coverage from all history, no confirmed zeros before history starts, out-of-order facts rejected, `INCREASING_EXITS` needs complete history, onboarding cannot revive offboarded, lifecycle completion Serializable.
4. **Auth and email reliability:** OTP attempt claiming and 15/hour cross-code cap, atomic invitation/reset tokens, reset clears lockout, outbox fencing and redaction on failure, worker hardening, graceful shutdown, placeholder secrets rejected, `.dockerignore`/`render.yaml` fixes.
5. **Dependencies and CI:** Next 16.2 -> 16.4.5, eslint-config-next to match, nodemailer 9 -> 10.3.1, transitive overrides in `pnpm-workspace.yaml`; `ci.yml` gains format check and a real-PostgreSQL `integration` job (never run on GitHub).
6. **Flagship decision trace** endpoint and UI panel.
7. Frontend: session expiry returns to sign-in, logout clears session, label fixes, payroll shows server totals.
8. New migration `202611060001_normalize_constraint_names` (renames truncated indexes and one FK; no structural change; exists so the drift check passes).

## 6. Remaining defects and technical debt

Ranked and costed in [PRIORITIZED_BACKLOG](./PRIORITIZED_BACKLOG.md) (items 1-30 plus P3/P4). The ones that block "real data" readiness:

- **P1:** user enumeration (lockout message, Argon2 skipped for unknown users, reset resend behaviour); workspace error handling blanks the shell (`workspace.tsx:1372,1525,1814`); joins/exits do not reconcile with headcount; future starters can stay preboarding; hiring target counts openings not seats; no production backup/restore path; throttler may see one proxy IP on Vercel->Render.
- **P2 security:** employees can delete HR-issued documents; payroll maker-checker by role only and read-then-update; account-lockout abuse and no forgot-password cooldown; 35 MB JSON bodies before auth; invitation token can reach logs; platform token in `sessionStorage` with inline-script CSP; no composite tenant FKs.
- **Debt:** very large files (`workspace.tsx` ~2,000 lines; `people`, `auth`, `workforce` services ~1,000 each); ~27,000 lines of CSS with 1,000+ `!important` in `enterprise-polish.css`; duplicated email rendering; in-memory throttler; hardcoded marketing claims in `page.tsx`; unbounded lists; stray tracked `tatus` file.

## 7. Maturity assessment and limitations

About **2.7 / 5** (about 2.0 before): _controlled alpha, strong prototype with several production-quality foundations._ Per-category scores and rubric: [MATURITY_SCORECARD](./MATURITY_SCORECARD.md). Limitations to keep in mind:

- It is one engineer-reviewer's judgement, not a certification; half-points are not precise.
- A score of 4+ needs real production evidence, which does not exist.
- Frontend and operations scores were **not re-verified** in a browser or hosted environment.
- Not a penetration test; passing tests do not prove absence of vulnerabilities.

## 8. Test coverage and verification results

Reported in [VERIFICATION_REPORT](./VERIFICATION_REPORT.md) (Windows 11, Node 24.16.0, pnpm 11.19.0, Docker 29.8.0, disposable PostgreSQL 17 at 127.0.0.1:55432):

| Item                           | Reported                                 | Status in this handoff                                                                                                                                                                   |
| ------------------------------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests                     | 29 suites, 210 tests pass                | Reported. Static `it(` count is 195 across 29 spec files; the gap is plausibly table-driven tests, **not confirmed**                                                                     |
| E2E                            | 71 tests, 3 suites, 3 consecutive passes | Reported. 3 E2E files exist; static `it(` count is 57 (same caveat)                                                                                                                      |
| Role acceptance (`pnpm uat`)   | 106 guarded routes pass                  | Reported                                                                                                                                                                                 |
| Migrations                     | 27 on an empty DB, no drift              | **Verified now:** 27 migration directories present. Deploy/drift result reported                                                                                                         |
| Format, lint, typecheck, build | Pass                                     | Reported (lint covers web only; API/worker have no lint script)                                                                                                                          |
| `pnpm audit --prod`            | No known vulnerabilities                 | Reported. **Verified now:** `next` 16.4.5, `nodemailer ^10.3.1`, React 19.2.6, Nest 11.2.3, Prisma 7.10.0 match the report. The audit itself was not re-run, and advisories change daily |
| Deployment config script       | Pass                                     | `verify-deployment-config.ps1` was edited about 12 s **after** the reports were written (one-line `exec node` regex update). Re-run before relying on the pass                           |

Mandatory-scenario coverage matrix (SELF, HR scope, Department/Org Executive, cross-tenant, history, plan transitions, self-approval, capacity, concurrency, outbox, audit): see VERIFICATION_REPORT. Tenant suspension and sessions have unit coverage only; durable email has mocked tests only. Three expected `ERROR` log lines from `EmailDeliveryService` in unit output are deliberate failure simulations.

## 9. Git branch and uncommitted changes

**Verified now:** branch `main`, HEAD `ff81e31` ("fix: finalize CitiSphere public UI polish"). Working tree has **67** `git status --short` entries: 59 modified tracked files (+2,165 / -1,000 lines) and 8 untracked entries. This matches the earlier "about 66" report (the count rose by the engineering-review files being finalized).

Untracked: `apps/api/prisma/migrations/202611060001_normalize_constraint_names/`, `apps/api/src/auth/independent-decision.ts`, `apps/api/src/prisma/prisma-errors.ts`, `apps/api/src/prisma/prisma-errors.spec.ts`, `apps/api/test/decision-governance.e2e.ts`, `docs/engineering-review/`, and the two pasted-text docs. This handoff adds `CLAUDE.md`, `PROJECT_HANDOFF.md` and `RESUME_INSTRUCTIONS.md`.

Modified areas: API services/controllers (auth, dashboard, email-operations, hr-operations, insights, leave, payroll, people, platform, recruitment, search, subscriptions, talent, workforce, workforce-plans), `main.ts`, `configuration.ts`, `all-exceptions.filter.ts`, web (`api.ts`, `workspace.tsx`, `workforce-planning.tsx`, `admin-workflows.tsx`, `assets-expenses.tsx`, `live-workflows.tsx`, `payroll-workflow.tsx`, `scenario-planning.tsx`, two CSS files, `next-env.d.ts`), worker, `ci.yml`, `Dockerfile.api`, `uat.ps1`, `verify-deployment-config.ps1`, `render.yaml`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.dockerignore`, three docs.

**Pre-existing user edits** (made before the review, preserved): `workforce-planning.tsx` and `workspace.tsx` (mixed with review additions, so diffs contain both), plus `admin-workflows.tsx`, `scenario-planning.tsx`, `product-system.css`, `docs/DEMO_ACCOUNTS.md`, `docs/USER_MANUAL.md` (user edits only). Do not separate or revert these without the user. `tatus` is tracked and unmodified; leave it.

## 10. Migration status and database precautions

- 27 migrations in `apps/api/prisma/migrations`. The newest, `202611060001_normalize_constraint_names`, is **untracked and not applied to the local demo database**, which was reported "up to date, 26 migrations" at baseline (read-only `migrate status` was the only command run against it).
- The migration only renames indexes and one foreign key. The app works without it; `prisma migrate status` will report it pending. Applying it (`pnpm db:deploy`) is the user's decision.
- All write-capable checks ran against a throwaway container, never the demo DB. E2E creates and drops its own schema but, without `TEST_DATABASE_URL`, targets `DATABASE_URL` from `.env` (a separate schema on the local demo server; refuses non-local hosts).
- Rules: never seed, reset, restore or migrate anything except a disposable database. `backups/` holds dated local dumps and is git-ignored; do not read or restore them.
- Future migrations should be additive (new tables/columns, `NOT VALID` constraints then validate) and each needs the drift check: `prisma migrate diff --from-config-datasource --to-schema`.

## 11. Known runtime verification gaps

Not verified anywhere: the web UI in a real browser (decision trace panel, session-expiry redirect, personal workspace containment, Executive pages after losing individual records, **upgraded Next.js 16.4.5 at runtime**); `apps/worker` at runtime (no automated test); Nodemailer 10 against real SMTP (use Mailpit); the new CI `integration` job on GitHub; Docker image builds; hosted deployment on the Vercel->Render path (including `req.ip` seen by the throttler, CSP, CSRF origin enforcement, which is production-only); backup and restore; load; accessibility with assistive tech; tenant suspension via E2E.

## 12. Security and privacy risks

- **Do not store real employee data** until the P1 items, backup/restore and an independent penetration test are done.
- Engagement date-range differencing and live polling are fixed. Low-threshold small cohorts remain (P3, backlog item 1).
- Account/identity enumeration via lockout message, timing and reset behaviour (P1); account-lockout abuse (P2).
- Application-only tenant isolation: a single missed `organizationId` filter is a cross-tenant leak; DB would accept cross-tenant references.
- Executive people directory still exposes organization/department directory data (names, department, team, location, manager in list view; detail strips `taxRegime`, personal email and phone for non-HR). Confirm exact fields in `people.service.ts` (list around lines 118-132, detail around 139-171) before changing policy.
- Throttler is in-memory and possibly keyed to a proxy IP; large pre-auth JSON bodies; invitation token reaching logs; platform token in `sessionStorage`; secrets baked into images and dev dependencies in final images (backlog 28).
- Payroll is internal preparation only, with role-only maker-checker and a read-then-update approval.
- `.env` exists locally (git-ignored, not read during this handoff). Never print or commit it.

## 13. Product expansion roadmap

From [PRODUCT_GAP_ANALYSIS](./PRODUCT_GAP_ANALYSIS.md) and the Expansion doc, in order of value:

1. Recorded plan **outcome review** (new table; closes the central loop) then Executive **decision queue** on the homepage (uses `decisionEligibility`).
2. Metric lineage counts (included/excluded people behind each number); data-quality insights (openings without demand, missing managers, overdue reviews); "unknown is not cleared" for auto-resolve; coverage indicators for attendance and reviews.
3. Approved-plan amendments (after outcome review); side-by-side scenario options; pre-approval decision packet.
4. Scheduled insight evaluation (needs a scheduler decision, section 15).
5. Defer: insight ownership/lifecycle expansion, related-condition grouping, assumption register, sensitivity analysis, milestones, delegation, evidence-linked notifications, SSO, billing.

## 14. Pending product-policy decisions

These are **undecided**. Current behaviour is a placeholder, not policy. Do not change or defend it as final without the user.

| #   | Decision                                                              | Current behaviour                                                                                                                                                                                     | Security / integrity implication                                                                                                                                                             | Recommendation                                                                                                                                                                                            | Consequences                                                                                                                                                                                                                          |
| --- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | May the **named plan owner** approve a plan?                          | Allowed, provided they did not create, edit or submit it. Rejecting one's own plan is allowed.                                                                                                        | An owner has a stake in the outcome; approval by the person accountable for delivery weakens independence, but blocking it stops the common "HR prepares, Executive owns and approves" flow. | Keep allowed. Record owner and approver in the audit log and decision trace, and flag owner-approved plans in the decision packet. Revisit a second-approver rule for large plans once delegation exists. | Keep: no workflow change, owner-approved plans stay visible. Block: stricter, but small tenants with one Executive cannot approve anything HR prepares for them, which needs a delegate or second Executive.                          |
| 2   | May **backup offers exceed** immediately available capacity?          | No. Offers reserve seats; a one-seat opening allows one outstanding offer, so a backup requires rejecting the first.                                                                                  | Over-reserving risks hiring beyond approved headcount; the Serializable checks currently make over-hire impossible.                                                                          | Keep strict now. Later, add an explicit, HR-justified exception (reason recorded, capped, still cannot convert beyond approved seats).                                                                    | Strict: fewer surprises, slower when a candidate declines late. Exception path: faster recovery but adds a policy object, audit and UI.                                                                                               |
| 3   | Should **Executives** access a limited people directory?              | Unchanged from before the review: Executives (org or department scope) can list and open directory records in scope; individual pay, reviews, leave etc. are removed. The access matrix is ambiguous. | Directory data (names, department, manager, location) is lower risk than HR data but still identifies people; it enables inference when combined with small cohorts and aggregates.          | Keep a **limited** directory (name, role, department, team) for Executives; drop contact details and detail-record pages; keep aggregates for everything else. Confirm with the user before changing.     | Limited directory: most privacy gain with little workflow loss; needs UI changes and test updates (existing tests rely on current access). Aggregates only: strongest privacy, breaks named-person navigation in plans and org views. |
| 4   | Do recruitment **openings without approved demand** remain permitted? | Permitted. `JobOpening.recruitmentDemandId` is optional; such openings sit outside the governed chain and have no capacity cap tied to a plan.                                                        | Hiring can bypass plan approval and the decision trace; capacity reservation does not protect them.                                                                                          | Allow them but surface a **data-quality insight** (backlog item 13) and exclude them from trace/outcome claims. Require demand only if the user wants a strict governed-hiring product.                   | Allow + flag: no workflow break, gap is visible. Require demand: strongest governance, but breaks ad-hoc hiring and existing demo data/tests.                                                                                         |

## 15. Infrastructure decisions still required

- **Where scheduled work runs** on the free hosting topology (needed for future-starter activation and scheduled insight evaluation). Currently `GET` writes insights and no job activates future starters.
- **Where encrypted off-site backups live** (may carry a recurring cost; requires user approval). Current scripts target the dev Compose stack; production is Supabase + S3.
- Whether to keep the free Vercel->Render topology or move; confirm the client IP seen by the throttler on it.
- Whether to put the CI `integration` job live on GitHub (needs a push, which is the user's call).
- Whether to apply the pending migration to the demo database.

## 16. Next implementation priorities

In order (details and acceptance criteria in [PRIORITIZED_BACKLOG](./PRIORITIZED_BACKLOG.md)):

1. Done: engagement anonymity (date-range differencing and live polling).
2. User enumeration prevention (item 6, M).
3. Frontend error handling (item 2, M).
4. Real-browser test (Playwright) of the flagship workflow: sign in as `maya@`, `aaron@`, `elena@northstar.local`; plan submit -> approve -> trace; session expiry; Executive pages.
5. Runtime verification of upgraded dependencies (Next 16.4.5, nodemailer 10, worker, Mailpit).
6. Outcome reviews and Executive decision queue (items 9-10; one additive migration).
7. Workforce metric reconciliation (items 3, 5, 14, 15).
8. Authorization policy consolidation (item 17, L) — highest structural value.
9. Backup, restore and deployment readiness (item 7, section 15), then an independent penetration test.

## 17. Exact instructions for continuing safely

See [RESUME_INSTRUCTIONS](./RESUME_INSTRUCTIONS.md). Short form: read `CLAUDE.md` and this file, re-run `git status --short` and compare with section 9, start a disposable PostgreSQL 17, write a failing API-level test before every authorization or concurrency change, run E2E three times in a row, and never commit, reset, clean, push, deploy or touch the demo database without explicit user approval.
