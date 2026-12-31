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
- `admin-workflows.tsx`, `scenario-planning.tsx`, `product-system.css`, `docs/product/DEMO_ACCOUNTS.md`, `docs/product/USER_MANUAL.md`: your edits only.

## Slice 1: shared design system and local failure, 2026-11-25

Branch `hardening/nov-2026`. Nothing committed. Format, lint, typecheck, API unit tests and build pass; `audit --prod` reports one high (pre-existing, transitive); API e2e passed three times (6 suites, 114 tests); browser e2e passes 140 of 140 after two test-side fixes (see VERIFICATION_REPORT).

- **Palette.** Graphite & Indigo replaces Navy/Cream/Coral. `cl-tokens.css` keeps every token name and changes values only. 46 hard-coded hex values of the old navy, deep navy and cream in `globals.css`, `enterprise-polish.css` and `product-system.css`, plus `#A8432F` in `globals.css` and `talent-lifecycle.css`, were replaced by the new equivalents so the classic workspace matches. Fonts are Inter and Space Grotesk through the existing CSS variable names.
- **Shared components.** `ledger/ui.tsx` (Button with primary, secondary, danger and ghost; StatusChip with a glyph per tone; Card; Panel; EmptyState; CoverageBadge, which reads Unavailable when the API gave no coverage flag), `ledger/skeleton.tsx`, `ledger/lineage-info.tsx` (popover: Escape and outside click close it). ErrorPanel's button now reads "Retry".
- **Non-fatal loads.** `/app` shell: `organization.ts` no longer swallows a failure or caches it; the top bar shows "Organisation name unavailable. Retry" and "Notifications unavailable. Retry". Classic `workspace.tsx`: notifications, `/me` and branding load with `Promise.allSettled`; a chip names what failed and retries; a failed refresh keeps loaded data. A 401 still ends the session in the API client.
- **Migrated.** Top bar and shell, Executive overview (buttons), Workforce plans list (StatusChip, Card, EmptyState).
- **`!important`.** 1,230 in `apps/web/app/**/*.css` before and after. No reduction: none was attempted, and the new CSS adds none.
- **Not done.** Dark mode. Real-browser check at 390/700/1024/1440. A dashboard that never loads in the classic workspace still shows the full-page message.

## Slice 1 follow-up: audit fix and whole-project palette sweep (2026-11-25)

- **Audit:** `pnpm audit --prod` reported 1 high in `effect`. Added override `effect@<3.22.1: ^3.22.1` in `pnpm-workspace.yaml`. Needs `pnpm install` and a re-run of audit, build and tests to confirm (Prisma's config package may pin effect).
- **Palette:** legacy CSS (`globals.css`, `enterprise-polish.css`, `product-system.css`, `talent-lifecycle.css`, `ux-cleanup.css`) remapped by property type. 1134 values converted; every hex is now a palette colour. Custom properties named success/warning/danger/info map to the status colours, so `--status-warning` is now #8A5A00 and no longer equals error. `!important` count unchanged at 1230 (separate piece of work).
- **Brand colour:** `icon.tsx`, `manifest.ts` and the default branding colour use #3F51D9. New `brand-color.ts` shows organisations still on the old database default (#568E68) in the product primary; a colour a company chose itself is kept.
- **Console errors:** duplicate React key on the Scenarios table fixed (column keys include the index); `data-scroll-behavior="smooth"` added to `<html>`.
- **Not done:** logo and OG PNG assets are still multi-colour; dark mode; `!important` reduction.

## Write actions in the redesigned pages (2026-11-26)

The `/app` pages could only read; every change sent the person to the classic workspace. These now work in place, through shared form pieces (`ledger/forms.tsx`: `useAction`, `Field`, `ActionMessage`). A failed save keeps what was typed and shows the API's own message; a success is announced to screen readers. The API stays the authority on who may do what.

- **Employee:** check in and out (only the sensible step is offered), request leave and cancel a pending request, add a goal and record progress, raise a service request, edit own contact details (a reason is required), enrol on a course, upload and download documents.
- **HR:** invite a person, create a job opening and open/close it, advance a payroll run one stage (the preparer still cannot approve), start a workforce plan.
- **Plan lifecycle:** submit, approve or reject (reason required) and archive, from the plan page. Plans waiting for a decision are listed on the HR and Executive home, with whether the signed-in person may decide each one (as reported by `decisionEligibility`).
- `useApi` now refreshes in place, so a save does not blank the page or lose its confirmation message.

- **Candidate pipeline (HR, Hiring page):** add a candidate to an open opening, move them between stages with a note, and create the employee record from an offer. The API decides which moves and conversions are allowed.

- **Payroll run creation (HR, Pay & benefits):** prepare a draft run for one or more people (period, pay date, base pay and optional components). The server calculates provident fund and ESIC; the preparer still cannot approve.

Still in the classic workspace (each page keeps its link): benefit enrolment, organisation settings (departments, teams, locations), scenario modelling, review cycles, leave policies and holidays, lifecycle checklists, attendance adjustments.
