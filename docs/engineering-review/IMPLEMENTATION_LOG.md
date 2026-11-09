# Implementation log

Work from the 2026-11-06 review. Nothing has been committed; see `NEXT_STEPS.md`.

## Batch 1: decision-chain integrity

- **Separation of duties:** `workforce-plans.service.ts` refuses approval by anyone who created, edited or submitted the plan, using `createdByUserId` and audit rows written in the same transactions. `decisionEligibility` on plan responses lets the UI show only permitted actions.
- **Plan state:** edit and archive use status-predicated updates. A plan with open recruitment demand cannot be archived.
- **Recruitment:** stage changes and candidate conversion re-establish their checks inside Serializable transactions. Offers reserve seats. Filled or unbacked openings cannot be reopened. Demands and jobs report aggregate `capacity`.
- **Conflict handling:** `prisma/prisma-errors.ts` recognizes commit-time serialization failures, which arrive as `DriverAdapterError` rather than `P2034` with the driver adapter. Before this, they returned 500. `AllExceptionsFilter` maps them to 409.
- **Tests:** `test/decision-governance.e2e.ts` is new. `organizational-scope.e2e.ts` no longer asserts self-approval, and its date-dependent data is fixed.

## Batch 2: access matches the matrix

- **Executives:** no individual pay, reviews, goals, leave, attendance, lifecycle plans, assets, expenses, or named work items. Payroll run totals are provided for approval. Files: `payroll`, `talent`, `leave`, `workforce`, `hr-operations`, `search`, `dashboard` services.
- **People detail:** `taxRegime` and change reasons are removed for non-HR viewers.
- **Personal workspace:** `scope=mine` on assets and expenses; `assets-expenses.tsx` shows a self-only view.
- **Independence:** `auth/independent-decision.ts` provides `assertIndependentDecision` (leave, expenses, reviews) and `assertHrContinuity` (access changes and both offboarding paths).
- **Payroll:** the preparer of a run cannot approve it.
- **Employees:** own offboarding plans and tenant-wide dashboard counts are removed.
- **Script:** `uat.ps1` now expects Executives to be denied `/attendance/team`.

## Batch 3: workforce evidence honesty

- Coverage is computed from all recorded history, so a range before history begins returns no points and `complete: false`, not confirmed zeros.
- A backdated preboarding record no longer extends coverage.
- A status or assignment change dated before an effective fact is rejected. A same-day date-only change is ordered after that day's facts.
- `INCREASING_EXITS` requires complete history.
- Completing onboarding only activates a preboarding employee, and cannot revive an offboarded one.
- Lifecycle task completion is Serializable, so concurrent final tasks cannot leave a plan unfinished.

## Batch 4: authentication and email reliability

- **OTP:** attempts are claimed before comparing; 15 failures per hour count across rotated codes; the cooldown race is closed through the partial unique index.
- **Tokens:** invitation and reset tokens are claimed atomically. Password reset clears lockout. Suspended users cannot activate through a pending invitation.
- **Email (API and worker):** completion updates are fenced to the claiming attempt. A failure recording a successful send no longer sends again. Sensitive payloads are redacted on permanent failure. Retry accepts only failed or waiting messages, and refuses redacted ones.
- **Worker:** pool error handler, in-flight guard, contained drain errors, SMTP timeouts, and no database client held during a send.
- **Operations:** graceful shutdown hooks, `exec node` in `Dockerfile.api`, bounded metric labels, 5xx logs with code and stack frames but no message, 366-day leave range cap, placeholder secrets rejected, `.dockerignore` covers nested `.env` files and `backups`, S3 settings added to `render.yaml`.

## Batch 5: dependencies and CI

- Next.js 16.2 to 16.4.5, eslint-config-next to match, nodemailer 9 to 10, plus transitive overrides in `pnpm-workspace.yaml`.
- `ci.yml` now runs the format check and a new `integration` job: real PostgreSQL, `migrate deploy`, drift check, E2E.
- Migration `202611060001_normalize_constraint_names` renames truncated indexes and one foreign key. It makes no structural change, and exists so the drift check can pass.

## Batch 6: flagship decision trace

`GET /workforce-plans/:id/trace` returns one connected record per plan: evidence, scenario, decision, demand, opening, hiring counts, and planned versus actual outcome.

- Outcome states: `NOT_APPROVED`, `UNVERIFIED`, `IN_PROGRESS`, `TARGET_MET`, `GAP_REMAINING`, plus `reviewDue` once the period ends.
- Actual headcount comes from effective-dated facts. It reports "unverified" rather than guessing when history does not cover the date, and states that it reflects all movement in scope, not only this plan's hires.
- Hiring appears as counts only, so it holds no candidate data and is safe for Executives. It is scope-checked like the plan.
- The plan detail page shows a Decision trace panel and hides approval for ineligible users.

Effect on the chain: "Measured workforce outcome" previously had no implementation. This provides the measurement. A recorded human review is the next step.

## Batch 7: engagement anonymity in workforce trends

- **Defect:** `GET /insights/workforce` filtered a pulse's responses by the caller's date range, then applied the anonymity threshold to that slice. Two ranges differing by one response revealed that person's score.
- **`insights.service.ts`:** the range now selects whole pulses by close date and never slices responses. Only pulses past their close date are reported, because an open pulse can be polled for the same effect. The trend date is the close date, not the latest response, so it no longer reveals timing.
- **`engagement.service.ts`:** closing a pulse early sets `closesAt` to now. Without this, an early-closed pulse would stay hidden until its original date. This also lets the existing `DECLINING_ENGAGEMENT` rule see early-closed pulses sooner.
- **Tests:** new `test/engagement-anonymity.e2e.ts` (7 tests). The shared pulse in `organizational-scope.e2e.ts` is now closed with fixed dates, and unit fixtures in `insights.service.spec.ts` describe a pulse by close date.
- **Definition used:** "closed" means past `closesAt`, including a pulse still marked `OPEN`, because `respond` refuses responses after that date and nothing closes pulses automatically. `DRAFT` pulses are excluded.
- **Behaviour change:** open pulses no longer appear in the Workforce Intelligence and Reports engagement trend. See `NEXT_STEPS.md`.
- **Not changed:** `GET /engagement/pulses/:id/analytics`, which still serves live results for open pulses. See backlog item 1.

## Batch 8: live engagement results

- **Defect:** `GET /engagement/pulses/:id/analytics` returned average, distribution and comments for open pulses, so polling while responses arrived isolated each new answer. Confirmed by test against the old code.
- **`engagement.service.ts`:** a pulse still collecting (or a draft) returns only `pulseId`, `responseCount`, `available: false`, `state: 'HIDDEN_UNTIL_CLOSED'` and a message. A closed pulse below its threshold returns `state: 'BELOW_THRESHOLD'` with no results. A closed pulse above it returns `state: 'AVAILABLE'` with full results. "Closed" means `CLOSED`, or `OPEN` past `closesAt`, when responses are already refused.
- **Comments:** returned sorted, so their order says nothing about who responded when.
- **`engagement-workflow.tsx`:** shows the count and the withheld message instead of analytics, with an updated page description and button label. Not browser-tested.
- **`prisma/seed.ts`:** new closed Northstar pulse, "Release readiness check-in", with 6 fictional Engineering responses, closing 7 days before the seed run so it falls in the default 30-day range. The open pulses are kept. Harborline got no closed pulse, as only one was requested, so its trend stays empty. No database was reseeded except the disposable one.
- **Access matrix:** Engagement row updated.
- **Tests:** 12 new E2E tests. Test-file review is in `VERIFICATION_REPORT.md`.

### Engagement data readers checked

| Reader                                                 | Finding                                                                |
| ------------------------------------------------------ | ---------------------------------------------------------------------- |
| `GET /engagement/pulses/:id/analytics`                 | **Leaked. Fixed here**                                                 |
| `GET /engagement/pulses` (`list`)                      | Count only, no scores. Department Executives see the whole-pulse count |
| `GET /insights/workforce`, `/insights/summary`         | Closed pulses only, since Batch 7. Covered by the differencing test    |
| `GET /insights/report.csv`                             | Built on `summary()`. Covered by the differencing test                 |
| Report Center, Workforce Intelligence, Executive pages | Web only; all read `/insights/workforce`                               |
| `GET /insights/explainable` (`DECLINING_ENGAGEMENT`)   | Already `status: 'CLOSED'` only. Covered by the differencing test      |
| Dashboard, search, notifications                       | No engagement query. Dashboard and search are in the differencing test |
| Audit log                                              | Records pulse lifecycle actions, no scores                             |
| Scheduled evaluation                                   | None exists. Insights are evaluated on `GET`, as above                 |
| `apps/worker`                                          | No engagement query                                                    |

## Also changed in the frontend

Session expiry returns to sign-in instead of a dead-end retry. Logout clears the stored session. The "rejectd" message is fixed. Approval inputs have labels. Payroll uses server totals.

## Existing uncommitted work

These files already had your uncommitted edits, which were preserved. Three of them also received the small additions noted above, so their diffs now contain both:

- `workforce-planning.tsx` and `workspace.tsx`: your edits plus this review's additions.
- `admin-workflows.tsx`, `scenario-planning.tsx`, `product-system.css`, `docs/DEMO_ACCOUNTS.md`, `docs/USER_MANUAL.md`: your edits only.
