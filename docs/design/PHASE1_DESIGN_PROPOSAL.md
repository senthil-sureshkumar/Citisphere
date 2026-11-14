# CitiSphere — Phase 0 baseline and Phase 1 design proposal

Date: 2026-11-12. Status: **Proposal approved (decisions in section 11). Full UI implementation has not started.** Branch `hardening/nov-2026`. Since approval, only the two approved security fixes (S1, S2) were implemented; no schema, dependency or environment file changed.

Evidence labels: **Verified** = read in the code or run in this session. **Reported** = stated in repo docs, not re-checked. **Not verified** = no check was possible.

---

## 0. Corrections to earlier statements

| Earlier statement                                        | Correction                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Nothing in the code imports BullMQ or Redis."           | Wrong for the worker. `apps/worker/src/main.ts:1-22` imports `bullmq` and `ioredis`; the queue worker starts only when `BULLMQ_ENABLED=true` (off by default) and then **requires** `REDIS_URL`. The API has no Redis code. Redis therefore stays until the worker's queue path is decided. |
| Handoff docs say "67 uncommitted paths on `main`".       | Stale. The review work was committed (`279ba77`, `ac6f2a1`, `249bff7` …). The tree is on `hardening/nov-2026`, and `git status` shows one modified file (`apps/web/next-env.d.ts`). `CLAUDE.md` still describes the old state.                                                              |
| Handoff lists user enumeration as the next unstarted P1. | Already fixed in commit `ac6f2a1` (see section 1).                                                                                                                                                                                                                                          |
| "There is a single-page app with no routing."            | Partly true. There is **hash routing** already: `workspace.tsx:1510-1515` pushes `#workspace/<role>[/<persona>]/<view>`. That is the natural base for the URL migration.                                                                                                                    |

---

## 1. Security concerns — verification and remediation plan

| #   | Documented concern                      | Status now                                                                                                                                                                                                                                                          | Evidence                                       |
| --- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | User enumeration at login / reset       | **Fixed (verified by reading).** One generic failure message; one Argon2 verification is always spent (dummy hash); locked, suspended and unknown users are indistinguishable. Reset returns a generic reply and issues decoy challenges. Not exercised at runtime. | `auth/auth.service.ts:37-46, 296-335, 785-800` |
| 2   | Account-lockout abuse                   | **Open.** Five wrong passwords lock any account for 15 minutes; anyone who knows an email and the org slug can lock a colleague out. Only the global 120/min throttler limits it.                                                                                   | `auth.service.ts:320-328`, `app.module.ts:39`  |
| 3   | Employee can delete HR-issued documents | **Confirmed open.** Delete is allowed when `document.employeeId === auth.employeeId`; nothing records who uploaded it. Needs an uploader/source marker before the rule can be written (schema field not checked yet).                                               | `workforce/workforce.service.ts:544-552`       |
| 4   | Payroll maker-checker                   | **Partly done.** Preparer ≠ approver and executive-only approval are enforced. The status change is read-then-update with no `status` predicate, so two concurrent requests can both pass the order check. Not run.                                                 | `payroll/payroll.service.ts:146-172`           |
| 5   | 35 MB JSON bodies before auth           | **Confirmed.** `express.json({ limit: '35mb' })` is global and runs before guards.                                                                                                                                                                                  | `main.ts:21`                                   |
| 6   | In-memory throttler / proxy IP          | **Confirmed in-memory.** `ThrottlerModule.forRoot` has no storage. Trust-proxy is opt-in via `TRUST_PROXY=true` (`main.ts:19`); whether the hosted path sets it is **not verified**.                                                                                | `app.module.ts:39`, `main.ts:19`               |
| 7   | Invitation token in a URL               | **Confirmed by design.** `/activate?token=…`. The email worker logs only `outboxId` and template, not the payload (checked `email-delivery.service.ts`); HTTP access logs and referrers were **not** checked.                                                       | `people/people.service.ts:103-104`             |
| 8   | Platform token in `sessionStorage`      | **Confirmed.**                                                                                                                                                                                                                                                      | `apps/web/app/page.tsx:971,1014`               |
| 9   | Application-only tenant isolation       | **Unchanged.** No RLS. `organizationId` appears 196 times in the schema; composite tenant FKs exist for some relations only. The route-classification test (`route-access.spec.ts`) guards authorization, not tenant filters.                                       | `prisma/schema.prisma`                         |
| 10  | Frontend errors blank the shell         | **Reported fixed** (commit message "full error sweep"). Not re-verified; there are no frontend tests.                                                                                                                                                               | git log `9c16264`                              |

### Prioritised remediation plan (all additive, each with a failing E2E test first per CLAUDE.md invariant 7)

| Order | Item                                                                                                                                                     | Why now                                                   | Size |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ---- |
| S1    | **Done.** Pre-auth JSON limit lowered to 1 MB; larger only on the two upload routes (section 1.1)                                                        | Cheap, removes the largest unauthenticated resource lever | S    |
| S2    | **Done.** Payroll status changes are claimed atomically; a losing request gets 409 (section 1.1)                                                         | Real concurrency gap in a money-adjacent workflow         | S    |
| S3    | **Done.** Uploader recorded (additive migration); employees may delete only their own uploads, unknown provenance is HR-only (see SECURITY_FOLLOWUPS.md) | Data-integrity issue                                      | M    |
| S4    | Lockout hardening: per-IP+account throttle, lock notice by email, no lock for known device                                                               | Removes the denial-of-service-on-a-colleague path         | M    |
| S5    | Persistent throttler storage (Redis or Postgres) and confirmed `TRUST_PROXY` on the hosted path                                                          | Needed before any hosted use; uses existing Redis         | M    |
| S6    | Move the activation token to a URL fragment or a one-time POST exchange                                                                                  | Keeps tokens out of logs and referrers                    | M    |
| S7    | Platform operator token to an HttpOnly cookie                                                                                                            | Removes JS-readable credential                            | M    |
| S8    | Independent penetration test; backup/restore drill on a disposable DB                                                                                    | Gate for any real employee data                           | L    |

These are independent of the redesign and can run in parallel with it. None of them blocks Phase 1 design work.

---

### 1.1 Fixes implemented (S1 and S2)

**S1 - request-body limits.** `main.ts` registered `express.json({ limit: '35mb' })` for every route, and the body is parsed before authentication, so any anonymous caller could make the server buffer and parse 35 MB per request.

- New `apps/api/src/common/request-body-limits.ts` exports `jsonBodyParser()`: 1 MB by default; 35 MB only for `POST /api/v1/documents`; 7 MB only for `PUT /api/v1/profile/photo`. Those two limits match the `contentBase64` maximums in `workforce.dto.ts` (about 25 MB and 5 MB of file content once base64 overhead is added). The match is by exact method and path, so look-alike paths such as `/documents/extra` do not inherit the larger limit. Trailing slashes are tolerated.
- Legitimate payloads were checked: the largest non-upload JSON field is the 100,000-character employee CSV import (`people.dto.ts`), well under 1 MB.
- Tests (`request-body-limits.spec.ts`, 5): default rejection with 413; small bodies still accepted; 26 MB accepted and 36 MB rejected on the document route; the same path with `PUT` rejected; photo 6 MB accepted and 8 MB rejected; look-alike path rejected. The spec failed first (the module did not exist) and passes now.
- Not changed: the upload routes still accept their larger body before authentication. Authenticating before parsing would need a different design (streamed upload or presigned URLs, which the S3 path already points toward). That is left as a later, separately reviewed item.

**S2 - payroll transitions.** `PayrollService.updateStatus` read the run, validated the next status, then called `update` with no status condition. Concurrent requests all passed validation against the same stale status.

- Reproduced before the fix: 8 simultaneous `READY -> APPROVED` requests all returned 200 against the original code (`decision-governance.e2e.ts`, new test "lets only one of several simultaneous requests advance a payroll run").
- Fix in `payroll.service.ts`: inside one `$transaction`, a conditional `updateMany` claims the transition (where id, organizationId and status equal the status that was read). If no row matches, the request fails with `409 Conflict` and nothing else is written. The item status update and the audit-log entry now happen in the same transaction, so an approval can no longer be recorded twice, an approver and approval time cannot be overwritten by a later request, and an audit entry cannot exist without its change. The conditional update relies on row locking under PostgreSQL's default isolation: the loser waits, re-evaluates, matches zero rows and fails. Serializable was not needed.
- Existing rules are untouched: step order, executive-only approval, preparer cannot approve, HR-only preparation.
- Tests: the E2E above now passes (exactly one 200 and seven 400 or 409, one `PAYROLL_APPROVED` audit entry, final status APPROVED); a unit test covers the 409 and that no audit entry is written when the claim fails. Full E2E ran three times at 99/99.

Not part of these changes (still open, investigated separately): document deletion by employees (S3), lockout abuse (S4), persistent throttler and trust-proxy (S5), activation token in the URL (S6), platform token storage (S7).

---

## 2. Test, build and browser baseline

Run on 2026-11-12 (Windows 11, Node 24.16.0, pnpm 11.19.0, Docker 29.8.0). Database used for everything that writes: a throwaway `postgres:17-alpine` container named `citisphere-audit-pg`, database `audit`, host port `127.0.0.1:55432`, no volumes (tmpfs). Isolation was checked before use: the container reports database `audit` with no mounts, and `prisma migrate status` printed `"audit" ... at "127.0.0.1:55432"`. The demo Postgres (`citisphere-postgres-1`, port 5432) was never connected to. After the browser session the disposable database held one session row, confirming that the login went there.

| Check                                                                       | Result                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`                                                         | **Pass**                                                                                                                                                                                                                                                                                  |
| `pnpm lint`                                                                 | **Pass** (web only; the API and worker have no lint script)                                                                                                                                                                                                                               |
| `pnpm typecheck`                                                            | **Pass**                                                                                                                                                                                                                                                                                  |
| `pnpm test` (unit)                                                          | **Pass**: 32 suites (31 before the new body-limit spec). The web app has no tests.                                                                                                                                                                                                        |
| `pnpm audit --prod`                                                         | **Pass** at the start of the session ("No known vulnerabilities"). Not re-run after the fixes, which add no dependencies.                                                                                                                                                                 |
| `pnpm build`                                                                | **Pass** (API `nest build` and web `next build`)                                                                                                                                                                                                                                          |
| `pnpm test:e2e`                                                             | **Pass**, three consecutive runs: 5 suites, 99 tests each (98 before the new payroll concurrency test)                                                                                                                                                                                    |
| Browser walkthrough                                                         | **Done manually** in the built-in browser against the disposable database: sign in as the seeded HR user, HR Overview, Planning (scenario and plan), the Decision trace panel, and the plan page at 390 px. No horizontal overflow at 390 px. Screenshots are in `docs/design/baseline/`. |
| Executive and Employee browser views, 820 px width, automated browser suite | **Not done.** Playwright is approved but not yet added.                                                                                                                                                                                                                                   |

Browser observations from the existing UI (HR role, seeded fictional data):

1. The flagship Decision trace panel works end to end on the seeded plan: baseline, scenario v1, approval by the Organization Executive with reason, demand fulfilled, 1 of 1 hired, outcome "Target reached" with actual 7 against target 6.
2. The trace shows "No workforce insight was recorded when this plan was created" for the seeded plan. That is the **unlinked insight** case described in section 5; it appears in the seed data, so the redesign must treat it as a normal state.
3. The trace is a plain numbered list at the bottom of a long plan page. It is easy to miss and has no stage states, links to the stage records, or next actions.
4. HR Overview shows "0%" attendance with "Recorded 0 / No record 16". With no attendance recorded, "0%" reads as a measurement. The redesign should present it as "No records today" (unverified), not a percentage.
5. While the Planning view is open, the sidebar highlighted "HR Overview" until the module finished loading, and a tab click made before the module loads is lost. Minor, but it shows the lack of per-route loading states.
6. The sign-in page and workspace load correctly; hash routes (`#workspace/hr/planning`) work and survive navigation.

Environment notes: Docker Desktop crashed on its first start and worked after one restart. Running `next dev` regenerated `apps/web/next-env.d.ts`; it is a Next-generated file, and it now matches the committed version, so the earlier modified state of that file is gone (it carried only generated content).

------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check` | **Pass** (all files, including this document after formatting) |
| `pnpm lint` | **Pass** (web only; the API and worker have no lint script) |
| `pnpm typecheck` | **Pass** (api, worker, contracts, web) |
| `pnpm test` (unit) | **Pass**: 31 suites, 232 tests (API only; the web app has no tests) |
| `pnpm audit --prod` | **Pass**: "No known vulnerabilities found" (advisories change daily) |
| `pnpm build` | **Not run.** It writes `.next`/`dist`; skipped to keep the tree untouched. Last reported pass in repo docs. |
| `pnpm test:e2e` | **Not run.** Docker Desktop is not running, so the disposable Postgres container could not start. The only Postgres reachable is the local service that holds the demo data, which CLAUDE.md forbids writing to. |
| Browser validation | **Not run**, for the same reason: logging in writes sessions, so the app cannot be exercised safely without a disposable database. |

**To finish the baseline** (needs your go-ahead to start Docker Desktop): start the `citisphere-audit-pg` container from CLAUDE.md, run `pnpm test:e2e` three times, then apply migrations and the seed to that container only and walk the flagship flow in the browser pane at 1440, 820 and 390 px. I would record screenshots as the "before" set for the redesign.

---

## 3. Product information architecture

### 3.1 Principles

1. **Navigate by job, not by module.** Today's names ("Talent", "Operations", "Insights & Reports", "Planning") describe departments of the software. New names describe what the person is trying to do.
2. **One decision area.** Insights, Scenarios, Workforce Plans and Recruitment Demand become one area, **Decisions**, organised by the Decision Thread (section 5).
3. **Personal workspace is not a second navigation tree.** HR and Executives keep their personal pages behind one switcher ("Me / Work") rather than repeating eight items.
4. **Navigation shows what the API will allow.** Items are derived from role and scope, but the API remains the authority. A hidden item is never a security control.
5. **No new roles.** CEO/CFO/CTO stay presentation text only (section 3.5).

### 3.2 Navigation maps

Counts include everything; nothing below the item level is removed, only regrouped. The existing views map as noted; the full view-to-route mapping is the first deliverable of implementation step 1 (the current `hrSections` table in `workspace.tsx` must be read in full to confirm it).

**Employee (EMPLOYEE · SELF) — 6 items, was 8**

```text
Home            today's shift/attendance, pending requests, goals due, pulse to answer
Time            attendance + leave (calendar, balances, request)
Growth          goals, reviews, learning, my analytics
Pay & Documents payslips, tax, benefits, documents, expenses, assets
Requests        service desk + activity feed + notifications
Profile         personal details, security (password, MFA, sessions)
```

**HR (HR · ORGANIZATION; plus EMPLOYEE · SELF) — 8 items + Me switcher, was 16**

```text
Overview        what needs HR attention today (queue), people health, upcoming dates
People          directory, employee record, onboarding, offboarding, org structure
Time & Leave    attendance review, leave approvals, holidays and policies
Performance     goals, review cycles, learning, engagement pulses
Hiring          jobs, applications, interviews, offers, convert to employee
Pay & Benefits  payroll runs (prepare), benefits, expenses, assets
Decisions       insight inbox, scenarios, plans, recruitment demand (Decision Thread)
Reports         standard reports and exports
Settings        company, access, policies, audit log, email operations
--- Me ▾        switches to the Employee navigation above
```

(Nine entries counting Settings; Settings sits in the footer of the rail, so the main rail has eight.)

**Department Executive (EXECUTIVE · DEPARTMENT; plus EMPLOYEE · SELF) — 5 items**

```text
Overview        decisions awaiting me, department health, recent outcomes
Workforce       department headcount, movement, attendance/leave patterns (aggregates)
Decisions       insights, scenarios, plans, demand, for my department
Hiring status   demand and opening progress (counts, no named candidates)
Reports         department reports
--- Me ▾
```

**Organization Executive (EXECUTIVE · ORGANIZATION; plus EMPLOYEE · SELF) — 6 items**

```text
Overview        decision queue, organization health, outcomes due for review
Workforce       organization headcount and history, with coverage shown
Departments     department comparison (aggregates)
Decisions       full Decision Thread across departments
Payroll         run totals and approvals only (no individual pay)
Reports         organization reports
--- Me ▾
```

**Platform Operations** — unchanged and separate (own login, own shell): tenants, provisioning, subscriptions, email operations.

### 3.3 What changes and what does not

| Change                                                                                           | Reason                                                              |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Attendance and Leave merge into **Time**                                                         | Same data (shifts, absence), same questions, two clicks today       |
| Insights, Scenarios, Plans, Demand merge into **Decisions**                                      | They are one chain and are only meaningful together                 |
| HR "Talent", "Operations", "Planning", "Administration" are split by job                         | The names do not tell a new user where anything is                  |
| Eight-item personal list repeated for HR and Executive becomes a switcher                        | Removes duplicate navigation and the "which Home am I on" confusion |
| "Analytics & Learning" splits: learning to **Growth**, analytics to the dashboards they describe | Analytics was a place with no job                                   |

### 3.4 Global elements

Search (people, pages, plans; scope-filtered by the API's existing `search` module), notifications, help, account menu. Search results must not include anything the user cannot open (already enforced server-side; the UI only renders what is returned).

### 3.5 Executive titles without new roles

`executivePersonas` (`workspace-catalog.tsx`) and the persona segment in the hash URL (`workspace.tsx:1510`) imply CEO/CFO/CTO variants. Decision: **remove persona from routing and from permission logic entirely.** Show a person's own job title (a field on the employee record) as the subtitle, and let scope (department or organization) be the only thing that changes content. The persona copy ("Workforce Financial Briefing") can become optional dashboard presets later, never a role.

---

## 4. URL structure and incremental migration

### 4.1 Target URLs

Path-based, role-neutral, shareable. Role and scope are not in the URL; the session decides what loads.

```text
/                                 public landing and sign-in (unchanged)
/activate?token=…                 unchanged (token handling per S6)
/app                              role home (Overview / Home)
/app/time                         /app/time/leave  /app/time/attendance
/app/growth                       /app/growth/goals  /app/growth/reviews  /app/growth/learning
/app/pay                          /app/pay/payslips  /app/pay/documents  /app/pay/expenses
/app/requests                     /app/requests/:id
/app/profile                      /app/profile/security
/app/people                       /app/people/:employeeId  /app/people/onboarding  /app/people/offboarding
/app/performance                  /app/performance/cycles  /app/performance/engagement
/app/hiring                       /app/hiring/jobs/:id  /app/hiring/applications/:id
/app/payroll                      /app/payroll/runs/:id
/app/decisions                    queue
/app/decisions/insights/:id
/app/decisions/scenarios/:id
/app/decisions/plans/:id          the Decision Thread (plan-centred)
/app/decisions/plans/:id/stage/:stage   deep link to one stage
/app/workforce                    /app/workforce/departments/:id
/app/reports
/app/settings/*                   company, access, policies, audit, email
/platform/*                       platform operations (separate)
```

Rules: filters and sort live in the query string; drawers and dialogs use `?panel=` so Back closes them; every record has a stable URL; unknown or forbidden routes render a 404/403 state, never a blank shell.

### 4.2 Migration strategy (strangler, no big bang)

1. **Mapping table first.** Generate `legacy hash → new path` from the existing `routeForView` and `hrSections`. This is data, reviewed once.
2. **Add the route shell.** One Next.js catch-all under `/app/[[...slug]]` that renders the **existing** `Workspace` component with `initialView` derived from the path. Behaviour is identical; URLs start working.
3. **Redirect legacy hashes.** On load, `#workspace/hr/people` is rewritten to `/app/people` with `history.replaceState`. Old bookmarks keep working; remove after two releases.
4. **Peel views off one at a time**, flagship first: `decisions/plans/:id`, then `decisions`, then Overview pages, then the rest. Each becomes its own route segment with its own file, loading and error states. The old view stays in `workspace.tsx` until its replacement ships, then is deleted in the same PR.
5. **Feature flag per view** (`NEXT_PUBLIC_UI_V2_<VIEW>`, read at build time) so the old and new versions can be compared on the same data. Flags are removed when a view is retired.
6. **Auth stays as it is.** Session cookie, `/api/citisphere` proxy and the API contract are untouched. Route guards are client-side checks over `/auth/me`, with the API as the real enforcement; a server-side `middleware` check is optional later and adds nothing to security.
7. **CSS retirement is last.** New components use the new tokens only. Old stylesheets (`globals.css`, `enterprise-polish.css`, `product-system.css`, `ux-cleanup.css`, `talent-lifecycle.css`) are deleted only after the last view that depends on them is gone, verified by a search for their class names. Nothing is deleted in Phase 1.

Risk to watch: `next.config.ts` builds the CSP and rewrites; path routes under `/app` must be covered by the same headers, and `robots`/`sitemap` should exclude `/app`.

---

## 5. The Decision Thread

### 5.1 What it is

A single, linked, vertical record of one staffing decision from first evidence to measured outcome. It answers four questions on one screen: **why was this needed, who approved it, how was it executed, did it work.** It is keyed by **workforce plan** because the plan is the first object that carries a decision; earlier stages are attached to it, and later stages hang from it.

### 5.2 Stages and their data (what exists today)

| #   | Stage              | Source today                                                                                                  | Notes / gap                                                                                                |
| --- | ------------------ | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1   | Evidence           | `trace.evidence.baselineDate`, `baselineHeadcount`; workforce history endpoints                               | Evidence and Insight share one API block today                                                             |
| 2   | Insight            | `trace.evidence.insights[]` (type, severity, status, explanation, detectedAt)                                 | Linked only through the plan's `baselineSnapshot` JSON, not a foreign key; may be empty (`unlinkedReason`) |
| 3   | Scenario           | `trace.scenario` (selected scenario, version)                                                                 | Scenario→insight link is also snapshot-only                                                                |
| 4   | Workforce Plan     | `trace` (name, status, period, baseline, target, gap) from `GET /workforce-plans/:id`                         | Authoritative record                                                                                       |
| 5   | Approval           | `trace.decision` (state, reason, decidedBy, decidedAt, history of submitted/approved/rejected)                | Separation of duties already enforced server-side                                                          |
| 6   | Recruitment Demand | `trace.demand` (status, requiredHeadcount)                                                                    | One per approved positive-gap plan                                                                         |
| 7   | Opening            | `trace.opening`                                                                                               | Single opening per demand today                                                                            |
| 8   | Hire               | `trace.hiring` (planned, filled, reservedByOffers, unfilled, first/last hire, days-to-hire)                   | Counts only, which already fits the Executive aggregate rule                                               |
| 9   | Outcome            | `trace.outcome` (`NOT_APPROVED` / `UNVERIFIED` / `IN_PROGRESS` / `TARGET_MET` / `GAP_REMAINING`, `reviewDue`) | `UNVERIFIED` is a first-class state, per invariant 5                                                       |

The whole thread renders from **one existing endpoint** (`GET /workforce-plans/:id/trace`). No backend change is required for the first version.

**Stage states.** Every stage is in exactly one of these, derived only from what `trace` returns. The component must not infer a relationship the data does not contain.

| State           | Meaning                                                                             | Example from the data                                                         |
| --------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **Completed**   | The record exists and its step is finished                                          | `decision.approvalState = APPROVED`; `demand.status = FULFILLED`              |
| **Pending**     | The step is still expected and nothing blocks it (it may be several steps away)     | Plan `SUBMITTED`, waiting for an approver                                     |
| **Blocked**     | The step cannot proceed; the reason comes from the API's own rule                   | Approval stage when the viewer authored the plan (separation of duties)       |
| **Unavailable** | The step does not apply, or the data cannot answer yet                              | Demand when the plan is not approved or the gap is zero; outcome `UNVERIFIED` |
| **Unlinked**    | A stage that should have a source has none recorded; shown as such, never filled in | `evidence.unlinkedReason`: no insight was recorded when the plan was created  |

"Unavailable" and "Unlinked" are visually distinct from "Pending": a missing link is a fact about the record, not work waiting to be done. Outcome `UNVERIFIED` uses the unavailable style with the API's explanation text.

**Data limitations in the first version (existing data only):**

1. Evidence and Insight both come from `trace.evidence`; the design shows them as two rows but they share one fetch.
2. The insight and scenario links live in the plan's `baselineSnapshot` JSON, not in foreign keys. Plans created without an insight, including the seeded flagship plan, show an **Unlinked** insight stage. Persisted insight-to-scenario links are deferred to a separately reviewed proposal (no migration now).
3. The scenario stage shows only what `trace.scenario` carries (name and version); the comparison view stays in the scenario screen.
4. One opening per demand, as the data model allows today.
5. The decision-queue endpoint is deferred; the first thread screen is opened from a plan, not from a cross-plan queue.
6. Executives see counts only at the Hire stage because `trace.hiring` returns only counts. The component renders what it receives and does not request candidate data.

### 5.3 Visual structure

```text
┌ Plan: Engineering Q1 headcount ──────────────── status: APPROVED ──┐
│ Engineering · 1 Jan – 31 Mar · owner A. Rao          Gap +4 / Target 38 │
├──────────────────────────────────────────────────────────────────────────┤
│  Why                 Decision            Execution          Result        │
│  ① Evidence ──┐      ⑤ Approval          ⑥ Demand           ⑨ Outcome    │
│  ② Insight  ──┼──▶   ④ Plan  ──▶         ⑦ Opening  ──▶     In progress  │
│  ③ Scenario ──┘      ⑤ …                 ⑧ Hire             33 / 38      │
├──────────────────────────────────────────────────────────────────────────┤
│ ● Evidence      Headcount fell 41 → 34 since 1 Jul         [complete data] │
│ ● Insight       Exits rising, 3 months         severity HIGH   OPEN        │
│ ● Scenario      "Backfill + 2" v3                          [compare v2 v3] │
│ ● Plan          Gap +4, period 1 Jan–31 Mar                                │
│ ● Approval      Approved by M. Iyer, 12 Nov · "Aligned with budget"        │
│ ● Demand        4 seats · OPEN                                             │
│ ◐ Opening       Senior Engineer · 2 offers out                             │
│ ◐ Hire          1 of 4 filled · 2 reserved by offers · 21 days so far      │
│ ○ Outcome       Not yet measurable · review due 31 Mar                     │
└──────────────────────────────────────────────────────────────────────────┘
 ● done   ◐ in progress   ○ not reached   ◌ unverified   ⊘ not applicable
```

- **Desktop:** the summary strip (Why / Decision / Execution / Result) sits above a vertical ledger. Selecting a row opens a right-hand context panel with its details and the single next action for that stage.
- **Mobile:** the strip collapses to a progress bar; the ledger is a single column; the context panel is a bottom sheet.
- **States per node:** done, in progress, not reached, **unverified** (the history does not cover the date — never shown as zero), blocked (names the reason, for example "Plan needs an approver who is not its author"), not applicable (a plan with a zero gap has no demand).
- **Actions appear on the stage they belong to**, and only when the API will accept them: Submit (plan stage), Approve / Reject (approval stage), Create demand (demand stage, HR), Create opening (opening stage, HR), Open applications (hire stage, HR).
- **Entry points:** from an insight ("Start a plan from this insight" creates a scenario pre-filled with the insight's evidence), from the Decisions queue, from a department page, from search.

### 5.4 Role views of the same thread

| Stage              | HR                                      | Executive (dept / org)                        | Employee |
| ------------------ | --------------------------------------- | --------------------------------------------- | -------- |
| 1–3 Why            | Full evidence                           | Aggregates only, within scope                 | None     |
| 4–5 Plan/Approval  | Full; cannot approve what they authored | Approve/Reject if independent                 | None     |
| 6–7 Demand/Opening | Create and manage                       | Read, with counts                             | None     |
| 8 Hire             | Named candidates, stages                | Counts only (as `trace.hiring` returns today) | None     |
| 9 Outcome          | Full                                    | Full (aggregate by nature)                    | None     |

### 5.5 Backend additions (optional, additive, each needs your separate approval)

1. A read-only `GET /decisions/queue` that aggregates "waiting for me" across insights, plans, demand and outcomes due, so the dashboards do not make five calls. Scope enforcement reuses the existing services.
2. Persist the insight→scenario→plan links as foreign keys (additive columns or a link table), so the thread no longer depends on a JSON snapshot. Needs a migration, so it requires the drift check and a decision from you.

---

## 6. Dashboard designs

Layout shared by all three: page title with scope chip; **"Needs you" band first**; then evidence/metrics; then recent activity. Metric tiles always show a value, a unit, a date, and a **data-coverage state**. Charts are small, annotated, and carry a table alternative.

### 6.1 Employee Home

```text
┌ Good morning, Priya ──────────────────────────────── Thu 12 Nov ─┐
│ ┌ Today ──────────────────────┐ ┌ Needs you (3) ────────────────┐ │
│ │ Not clocked in    [Check in]│ │ ▸ Answer Q4 engagement pulse  │ │
│ │ Shift 09:00–17:30           │ │ ▸ Goal "API docs" due Fri     │ │
│ │ Leave: 12.5 days available  │ │ ▸ Sign updated policy         │ │
│ └─────────────────────────────┘ └───────────────────────────────┘ │
│ ┌ My requests ────────────────┐ ┌ This month ────────────────────┐ │
│ │ Leave 24–26 Nov  Pending    │ │ Attendance 19/21 days   ▁▃▅▇   │ │
│ │ Expense #118     Approved   │ │ Learning 1 course in progress  │ │
│ │ [New request ▾]             │ │ Latest payslip: 28 Oct [View]  │ │
│ └─────────────────────────────┘ └───────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
```

Daily use first: check in, request leave, answer a pulse. Mobile shows Today, Needs you, then everything else as a list, with a bottom tab bar (Home, Time, Growth, Pay, More).

### 6.2 HR Overview

```text
┌ People Operations ─ Organization ──────────────── 12 Nov 2026 ──┐
│ NEEDS ATTENTION (queue, sortable, each row has its own action)    │
│  Leave approvals 7 │ Onboarding tasks overdue 3 │ Reviews due 12 │
│  Expense/payroll steps 2 │ Open insights 4 │ Applications new 9   │
├───────────────────────────────┬──────────────────────────────────┤
│ Headcount 212  ▲ +3 (30d)     │ Insight inbox                     │
│ Joins 6 · Exits 3 · [complete]│  ● Exits rising, Engineering  HIGH│
│ ▁▂▃▃▄▅▅▆ 12-month line        │  ● Review completion 61%     MED  │
│ Dept split (bar)              │  [Open in Decisions]              │
├───────────────────────────────┼──────────────────────────────────┤
│ Time today: 188 present,      │ Hiring pipeline                   │
│ 14 on leave, 10 not recorded  │  Openings 5 · Offers out 3        │
│ Upcoming: 3 starters, 2 exits │  Seats filled 8 / 14              │
└───────────────────────────────┴──────────────────────────────────┘
```

The queue is the product's daily surface for HR. Tiles that cannot be computed honestly say "unverified", with a reason, instead of a number.

### 6.3 Executive Overview (organization or department scope)

```text
┌ Workforce briefing ── Organization ▾ (or Engineering) ── 12 Nov ┐
│ DECISIONS FOR YOU (2)                                             │
│  ▸ Plan "Engineering Q1" submitted by HR      [Review] [Thread]   │
│  ▸ Payroll run Oct ready, total ₹ 1.84 Cr     [Review]            │
│ OUTCOMES DUE (1)                                                  │
│  ▸ "Support Q3 backfill": target 28, actual 26   GAP_REMAINING    │
├────────────────────────────┬─────────────────────────────────────┤
│ Headcount 212 ▲ +3         │ Signals (explainable)                │
│ Exits (12m) 19, trend ▲    │  Exits rising: Engineering           │
│ History coverage: complete │   evidence ▸  suggested action ▸     │
│ ▁▂▃▃▄▅▅▆                   │ Engagement (closed pulse only)       │
├────────────────────────────┴─────────────────────────────────────┤
│ Departments (org scope): headcount · open seats · attrition · plan │
│ health  — a table with sparkline per row; click opens the thread   │
└──────────────────────────────────────────────────────────────────┘
```

No individual pay, reviews, leave or named work items anywhere on this page (invariant 2). Insights are visually distinct (violet accent, "Why this?" disclosure) from ordinary metrics.

---

## 7. Design system: Calm Ledger

### 7.1 Character

Quiet, exact, document-like. Information is structured with **rules, alignment and numerals**, not with cards and shadows. The one memorable element is the Decision Thread. Everything else is restrained so the thread and the queue stand out.

### 7.2 Colour (tokens, light first)

Contrast ratios below are estimates from the hex values and must be checked with a tool during implementation.

| Token                    | Hex                                   | Use                                         |
| ------------------------ | ------------------------------------- | ------------------------------------------- |
| `--bg`                   | `#F4F5F7`                             | App background                              |
| `--surface`              | `#FFFFFF`                             | Panels, tables                              |
| `--surface-sunk`         | `#EDEFF3`                             | Table headers, inset areas                  |
| `--line`                 | `#D9DEE6`                             | Rules and borders (main structural device)  |
| `--ink`                  | `#16202E`                             | Primary text                                |
| `--ink-2`                | `#44505F`                             | Secondary text                              |
| `--ink-3`                | `#667180`                             | Tertiary text (≥ 4.5:1 on white, to verify) |
| `--brand`                | `#2B4FB3`                             | Primary actions, links, current stage       |
| `--brand-weak`           | `#E6ECFA`                             | Selected rows, current-stage fill           |
| `--insight`              | `#6B4FBB`                             | Insights only — never used for status       |
| `--insight-weak`         | `#EFEAFA`                             | Insight surfaces                            |
| `--ok` / `--ok-weak`     | `#1E7A4F` / `#E3F3EA`                 | Success                                     |
| `--warn` / `--warn-weak` | `#9A5B00` / `#FBF0DC`                 | Needs attention                             |
| `--bad` / `--bad-weak`   | `#B3261E` / `#FBE5E3`                 | Error, rejected, destructive                |
| `--unverified`           | `#667180` on `#EDEFF3` dashed outline | Unknown data (never green, never zero)      |

Status is never conveyed by colour alone: every state also has an icon and a word. Dark theme uses the same token names with re-mapped values; the app currently forces `data-theme="light"` (`layout.tsx`), so dark mode is a later, optional step.

### 7.3 Typography

- **UI and body:** IBM Plex Sans (400/500/600), 14 px base on dense screens, 16 px on mobile and forms.
- **Page titles and larger editorial headings only:** Source Serif 4 (600), used sparingly (page titles, the thread title, empty-state headings). It is never used in tables, forms, navigation, buttons, labels, or for operational numbers.
- **Numbers:** IBM Plex Sans with tabular figures everywhere (tables, metrics, dates), so numbers stay aligned and readable. No monospace for labels.
- Scale (px / line-height): 12/16, 13/18, 14/20, 16/24, 20/28, 24/32, 32/40. Line length under 80 characters. Sentence case; no all-caps labels.
- Both families load through `next/font/google` (already used for Manrope); no new dependency.

### 7.4 Spacing, shape, elevation

- 4 px base: 4, 8, 12, 16, 24, 32, 48. Page gutter 16 (mobile) / 24 (tablet) / 32 (desktop).
- Radius by role, not one value: 4 px for badges and inputs, 6 px for buttons, 10 px for panels and sheets.
- Elevation: none by default; one shadow level for menus and dialogs. Structure comes from 1 px rules.

### 7.5 Components

Keep and re-skin what `ui-foundation.tsx` already provides (PageHeader, StatCard, StatusBadge, EmptyState, ErrorState, Tabs, FormField, DataTable, Modal, Drawer, Timeline, Skeleton), move it into `packages/ui` with the new tokens, and add:

| New component              | Purpose                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| `DecisionThread`           | The nine-stage ledger and summary strip (section 5)                                               |
| `NeedsYouList`             | Ranked work queue; every row has a verb button and a link to its record                           |
| `CoverageBadge`            | `complete` / `partial` / `unverified` with a tooltip explaining the date range                    |
| `InsightCard`              | Insight with "Why this?" evidence disclosure and suggested action                                 |
| `Metric`                   | Value, unit, as-of date, delta, coverage; replaces ad hoc stat cards                              |
| `Sparkline` / `TrendChart` | Small SVG charts with an accessible table alternative                                             |
| `AppShell` + `NavRail`     | Rail (desktop), icon rail (tablet), bottom bar + sheet (mobile)                                   |
| `RecordHeader`             | Title, status, scope chip, primary action, secondary menu                                         |
| `ConfirmDialog`            | Consistent destructive/irreversible confirmation naming exactly what happens                      |
| `RouteBoundary`            | Per-route loading, error, forbidden and not-found states, so a failed call never blanks the shell |

Charts: no charting library is installed. Start with hand-built SVG for sparklines and bars (small, accessible, no dependency); revisit a library only if line/area charts with tooltips become common. Any dependency addition needs your approval.

### 7.6 Responsive layouts

| Width    | Layout                                                                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ≥ 1280   | Rail 232 px + main + optional 360 px context panel                                                                                                                                                |
| 960–1279 | Icon rail 64 px + main; context panel becomes a drawer                                                                                                                                            |
| 640–959  | Top bar with menu drawer; single column; tables become stacked rows                                                                                                                               |
| < 640    | Bottom tab bar (4 + More), sheets instead of dialogs, 44 px touch targets; approvals and quick requests are first-class, large tables are summarised with "open on desktop" only as a last resort |

One breakpoint set (640 / 960 / 1280) replaces the 20-odd values in the current CSS.

### 7.7 Interaction principles

- Every action says what it does ("Approve plan", not "Submit") and the confirmation repeats the same verb ("Plan approved").
- Destructive or irreversible actions name the object and the consequence; no generic "Are you sure?".
- Errors say what happened and how to fix it; they do not apologise.
- Empty states offer the next action.
- Optimistic updates are not used for governance actions (approvals, payroll, hires); the screen shows the server's answer.
- Motion only to show a change (opening a panel, a stage completing); reduced-motion respected.
- Keyboard: visible focus ring on every control, logical order, `Esc` closes layers, thread rows are a roving-focus list.
- Accessibility target WCAG 2.2 AA, checked with the installed `accessibility` skill plus manual keyboard and screen-reader passes before each view ships.

---

## 8. Screen-by-screen list (for implementation, in build order)

| #   | Screen                                         | Roles          | Backed by existing endpoints                                                                  |
| --- | ---------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------- |
| 1   | App shell and navigation                       | all            | `/auth/me`, `/dashboard`                                                                      |
| 2   | Decision Thread (plan detail)                  | HR, Executive  | `/workforce-plans/:id`, `/:id/trace`                                                          |
| 3   | Decisions queue                                | HR, Executive  | `/workforce-plans`, `/insights/explainable`, `/recruitment/demands` (queue endpoint optional) |
| 4   | Insight detail and "start plan"                | HR, Executive  | `/insights/explainable`, `/scenarios`                                                         |
| 5   | Scenario builder and compare                   | HR, Executive  | `/scenarios`, `/:id/compare`                                                                  |
| 6   | Executive Overview                             | Executive      | `/dashboard`, `/insights/*`                                                                   |
| 7   | HR Overview                                    | HR             | `/dashboard`, `/insights/*`, leave/people lists                                               |
| 8   | Employee Home                                  | all            | `/dashboard`, attendance, leave, goals                                                        |
| 9   | Time (attendance + leave)                      | all            | `/attendance`, `/leave`                                                                       |
| 10  | People directory and record                    | HR (exec read) | `/people`                                                                                     |
| 11  | Hiring (jobs, applications)                    | HR             | `/recruitment/*`                                                                              |
| 12  | Growth, Pay & Documents, Requests, Profile     | all            | existing employee endpoints                                                                   |
| 13  | Performance, Pay & Benefits, Settings, Reports | HR             | existing                                                                                      |

---

## 9. How the redesign preserves backend, authorization, integrity and workflows

1. **No API or schema change is required** for steps 1–12. The UI keeps calling `/api/citisphere` with the same cookie session; contracts in `packages/contracts` are unchanged.
2. **Authorization stays server-side.** Navigation visibility is a convenience; each route also handles a 403/404 from the API with a proper state. `route-access.spec.ts` continues to fail any new unclassified route.
3. **Tenant isolation unchanged.** Every query remains scoped by `auth.organizationId`. The UI never sends an organisation id.
4. **Executive aggregate rule.** Executive screens consume only endpoints that already return aggregates; the Decision Thread's Hire stage shows counts because `trace.hiring` returns counts. A UI test per Executive view asserts no individual fields are rendered.
5. **Separation of duties** is enforced by the API and surfaced, not duplicated: buttons are disabled with the reason returned by the API (for example "the person who prepared this run cannot approve it").
6. **Data honesty.** `CoverageBadge` and the `unverified` node state render the API's `complete: false`/`UNVERIFIED` as such. A component must never default missing data to 0.
7. **Concurrency and capacity.** No client logic replaces Serializable transactions; the UI handles the 409 the API returns and refreshes.
8. **Outbox and audit** are side effects of the same API calls, so they are unchanged.
9. **Workflows** (flagship chain, onboarding, leave, payroll) are migrated view by view behind flags, with the old view kept until its replacement passes a browser walkthrough.
10. **Safety net:** a Playwright suite is added **before** the first migrated view ships (flagship flow, three roles, three widths), running against a disposable database in CI. This also closes the "no frontend tests" gap. It needs a dependency decision from you.

---

## 10. Prioritised implementation roadmap

Sizes: S ≈ days, M ≈ 1–2 weeks, L ≈ 3+ weeks (rough, for one engineer). Nothing starts without your approval.

| Phase | Work                                                                                                                                                   | Depends on      | Risk                               | Size |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ---------------------------------- | ---- |
| 0     | Finish baseline on a disposable DB (E2E ×3, browser "before" screenshots); security items S1, S2                                                       | Docker on       | Low                                | S    |
| 1     | View-to-route mapping table; `/app` catch-all shell rendering the existing workspace; legacy hash redirect                                             | 0               | Low                                | S    |
| 2     | Tokens and `packages/ui` skeleton (colours, type, spacing, `AppShell`, `NavRail`, `RouteBoundary`); new CSS isolated from old CSS                      | 1               | Medium: coexistence of two systems | M    |
| 3     | Playwright suite for the flagship flow and role access, plus CI job                                                                                    | 0, dep approval | Low                                | M    |
| 4     | **Decision Thread** screen on `/app/decisions/plans/:id` (flagged), then Decisions queue                                                               | 2, 3            | Medium                             | M    |
| 5     | Executive Overview and Department views                                                                                                                | 4               | Medium (aggregate-only rule)       | M    |
| 6     | HR Overview, People, Hiring, Time & Leave                                                                                                              | 4               | Medium                             | L    |
| 7     | Employee Home and the six employee areas; mobile bottom bar                                                                                            | 2               | Low                                | M    |
| 8     | Insight → Scenario → Plan entry flow; optional queue endpoint; optional FK links (separate approval)                                                   | 4               | Medium                             | M    |
| 9     | Security items S3–S7 in parallel with 4–8                                                                                                              | none            | Medium                             | M–L  |
| 10    | Retire old CSS and old views; accessibility audit with assistive tech; performance pass (React rules skill); penetration test and backup/restore drill | all             | Medium                             | L    |

Ordering rationale: the Decision Thread is the product's differentiator and already has its data, so it goes first among the screens; the shell and tokens must exist before it; tests must exist before any view is replaced; employee screens carry the least risk and the least differentiation, so they follow.

---

## 11. Decisions

Recorded from your approval on 2026-11-12:

1. **Docker and baseline:** approved, with the isolation conditions. Done as described in section 2.
2. **Playwright:** approved as a project-local dev dependency. **Not yet added**; the first implementation step is a small flagship-flow suite (sign in as HR and Executive, open the plan, assert the thread and the Executive aggregate-only rule) running against a disposable database.
3. **Decision Thread:** approved, keyed by plan, nine stages, existing data only, no migration. Decision-queue endpoint and persisted insight links deferred to a separate proposal.
4. **Personas:** approved for removal from routes and permission logic. Job titles are presentation only.
5. **Typography:** IBM Plex Sans primary; Source Serif 4 selectively for large headings (section 7.3).
6. **Security:** S1 and S2 implemented (section 1.1); S3 (document deletion) implemented with an additive migration; S4 to S7 investigated in SECURITY_FOLLOWUPS.md, not changed.
7. **Engineering standards:** section 12 applies to all work.

**Open decisions for you**

1. Approve starting implementation at roadmap phase 1 (route shell) and phase 2 (tokens and shell components), with the Playwright suite alongside?
2. S3 (document deletion) needs an additive column to record the uploader. Do you want that proposed as a migration for review, or handled without a schema change (for example, only HR may delete HR-issued categories)?
3. The pre-auth upload routes still accept up to 35 MB before sign-in. Do you want a separate proposal for authenticated, streamed or presigned uploads?

Nothing further will be implemented until you reply.

---

## 12. Engineering standards for the implementation

These apply to every change; they come from your instructions and from how the repository is built today.

- **Follow the repository.** Components keep the existing TSX conventions and the shared primitives in `ui-foundation.tsx`; services keep the Nest controller/service/DTO layout and the `ForbiddenException`/`ConflictException` style; tests stay beside the code (`*.spec.ts`) or in `apps/api/test` for API-plus-database behaviour.
- **Small, reviewable changes.** One purpose per change; the old view stays until its replacement is verified; no restructuring for its own sake. Large files (`workspace.tsx`, the biggest services) are split only when a view is being replaced, by moving whole responsibilities, not by wrapping them.
- **Abstractions must earn their place.** No factories, generic frameworks, provider layers or wrappers unless they remove real duplication that already exists. Prefer a plain function or component with typed props.
- **Types.** No `any`; no casts to silence the compiler. API shapes come from `packages/contracts` where they exist; the trace response type is declared once and reused by the thread component.
- **States.** Every data-dependent component has loading, empty, error and forbidden states from `RouteBoundary` and the existing `LoadingState`/`EmptyState`/`ErrorState`.
- **Comments** explain business rules, security decisions and non-obvious trade-offs (for example why a payroll claim is conditional), not what the next line does.
- **Tests with behaviour.** Authorization and concurrency changes get a failing API-level E2E first (CLAUDE.md invariant 7). UI work gets Playwright tests of real workflows and role limits, not snapshot tests of markup.
- **Reuse before inventing.** Before adding a pattern, check how the repository already does it (for example the Serializable retry in `recruitment.service.ts`, the `ui-foundation` primitives, the route-access manifest).
- **Verification with every change:** format, lint, typecheck, unit tests; E2E when the API changes; a browser check when the UI changes; each stated in the change description with what was not verified.

---

## 13. Status of the representative vertical slice

Implemented and verified in a browser (screenshots in `docs/design/slice/`); the rest of the application is unchanged.

- **Routes:** `/app` (HR overview), `/app/decisions` (plans), `/app/decisions/plans/:planId` (workforce plan with the Decision Thread). Signed-out visitors are sent to sign in and returned to the page they asked for (only addresses inside `/app` are accepted). HR lands on `/app` after sign-in when `NEXT_PUBLIC_UI_V2=true`; otherwise sign-in is unchanged and `/app` is reachable by address.
- **Navigation:** the approved HR navigation. Items that have not moved open the closest classic view and are labelled "Classic". Executives and employees see a link to their classic workspace on `/app` (not rolled out).
- **Design system foundation:** `app/calm-ledger.css` (tokens and the components used by the slice, all prefixed `cl-` so they do not touch existing styles) and IBM Plex Sans plus Source Serif 4 through `next/font`. Serif is used for page titles and the brand only.
- **Components:** `AppShell`, `Metric` (a missing figure shows "Unavailable", never 0), `DecisionThread` and its pure model `deriveThreadStages`, plans list, HR dashboard, state panels. Roughly 900 lines in `app/ledger`, no new runtime dependency.
- **Data limits** are as listed in section 5.2: the seeded plan shows an Unlinked insight because that plan was created without one.
- **Not in the slice:** actions on the thread (submit, approve, create demand) stay in the classic Planning view, reached through "Manage in classic Planning"; Executive and Employee dashboards; the decision queue; dark theme.
