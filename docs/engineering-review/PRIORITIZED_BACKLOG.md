# Prioritized backlog

Open items only; completed work is in `IMPLEMENTATION_LOG.md`. Every item was found by code tracing and has not been reproduced at runtime unless stated. Complexity: S is under a day, M is a few days, L is a week or more.

## P1: reliability, security and core correctness

### 1. Engagement anonymity: done, with lower-risk residuals

Date-range differencing and live polling are both fixed (`IMPLEMENTATION_LOG.md`, Batches 7 and 8). Remaining, and now P3:

- **Small cohorts:** the minimum threshold can be 3 (`engagement.dto.ts`), which can reveal unanimous scores in a small department. **Decision needed:** whether to raise the floor.
- **Scope comparison:** someone holding both a department and an organization view could compare a closed pulse's two aggregates.
- **Count scope:** `GET /engagement/pulses` shows Department Executives the whole-pulse count.
- **Rule mismatch:** `DECLINING_ENGAGEMENT` counts only `status: 'CLOSED'`, so an `OPEN` pulse past its close date feeds the trend but not the rule. Nothing closes pulses automatically. Not a privacy issue.

### 2. Workspace error handling hides everything: code written and tested, one residual

- **Evidence:** `workspace.tsx:1372,1525,1814`. One failed request such as branding or notifications blanks the shell and any unsaved form, and "Try again" refetches only the dashboard.
- **Risk:** severe UX obstacle, lost work. **Complexity:** M.
- **Change:** make branding, notifications and `/me` non-fatal, and keep the shell on refresh failure.
- **Tests:** component or Playwright test with a failing endpoint.
- **Status (2026-11-25):** the classic workspace now loads branding, notifications and `/me` independently (`Promise.allSettled`), names what is unavailable and offers Retry, and keeps already-loaded data when a refresh fails. The /app shell shows the same for branding and notifications. Specs `partial-failure.spec.ts` and `sidebar-widths.spec.ts` pass in the browser suite. Remaining: a dashboard that never loaded still shows the full-page message in the classic workspace.

### 3. Joins and exits do not reconcile with headcount

- **Evidence:** `people.service.ts`, `recruitment.service.ts`. A preboarding start counts as a join at the start date, while headcount rises only at activation. A preboarding no-show counts as an exit with no headcount change.
- **Risk:** misleading evidence feeding insights. **Complexity:** M.
- **Change:** count a join on the first transition to active, and an exit only from an active state.
- **Tests:** fact-replay unit tests for no-show and rehire.

### 4. Future starters can stay preboarding indefinitely

- **Evidence:** `auth.service.ts` activation only flips status when `joinedAt <= now`; direct hires have no lifecycle plan and no job transitions them later.
- **Complexity:** M. **Depends on:** a scheduled job. **Decision needed:** where scheduled work runs on the free topology.

### 5. Hiring target counts openings, not seats

- **Evidence:** `scenarios.service.ts:185,189`, `workforce-insights.service.ts:318`. One opening for 10 seats gives target 1, and no `HIRING_GAP` fires.
- **Complexity:** S to M. **Change:** sum seats minus hires. **Note:** changes scenario numbers, so review demo data.

### 6. User enumeration

- **Evidence:** `auth.service.ts` login message, Argon2 skipped for unknown users, reset resend returns different statuses for real tokens.
- **Complexity:** M. **Change:** decoy challenges, one lockout message, dummy verify.

### 7. Production backup and restore

- **Evidence:** `backup.ps1`, `restore.ps1` target dev Compose; production uses Supabase and S3. Restore has no checksum check or transaction.
- **Complexity:** M. **Decision needed:** where encrypted off-site backups live, which may cost money.

### 8. Throttling behind the proxy

- **Evidence:** `main.ts:18`, `render.yaml`, in-memory throttler. **Needs a runtime check** of `req.ip` on the hosted path.

## P2: flagship decision chain

| #   | Item                                     | Why                                                               | Complexity | Depends on      |
| --- | ---------------------------------------- | ----------------------------------------------------------------- | ---------- | --------------- |
| 9   | Recorded plan outcome review             | Trace computes the outcome; a human conclusion closes the loop    | M          | Migration       |
| 10  | Executive decision queue on the homepage | Uses `decisionEligibility`; answers "what needs my decision?"     | S          | None            |
| 11  | Approved-plan amendments                 | Approved plans cannot change at all today                         | L          | Migration       |
| 12  | Side-by-side scenario options            | Compare today is only against the previous version                | M          | None            |
| 13  | Data-quality insights                    | Openings with no demand, missing managers; fits the rule engine   | M          | Rule evaluation |
| 14  | Metric lineage counts                    | Show included and excluded people behind headcount                | S          | None            |
| 15  | Unknown is not "cleared"                 | An insight auto-resolves when coverage is incomplete              | S          | None            |
| 16  | Scheduled insight evaluation             | `GET` writes today, and department insights go stale in HR's view | M          | Scheduling      |

Openings without recruitment demand remain allowed, which sits outside the governed chain. **Decision needed:** whether to require demand for all openings, or surface them as a data-quality condition (item 13 assumes the latter).

## P2: integrity and hardening

| #   | Item                                                                             | Complexity | Notes                                |
| --- | -------------------------------------------------------------------------------- | ---------- | ------------------------------------ |
| 17  | Shared authorization policy layer replacing per-service helpers                  | L          | Root cause of the Executive exposure |
| 18  | Composite tenant foreign keys and invariant CHECK constraints                    | L          | Additive; `NOT VALID` then validate  |
| 19  | `RoleAssignment` unique index treats NULL department as distinct                 | S          | `NULLS NOT DISTINCT`                 |
| 20  | Employee document deletion and uploader tracking                                 | M          | Migration                            |
| 21  | Leave balance drift when holidays change after a request                         | M          | Persist allocations                  |
| 22  | Future-dated employee changes alter the roster immediately                       | M          |                                      |
| 23  | Scenario `PATCH` recalculates even when only the name changes                    | S          |                                      |
| 24  | Deleting a department turns its scenarios and plans organization-wide            | S          |                                      |
| 25  | Moving a team leaves members in the old department                               | S          |                                      |
| 26  | Route-specific body limits instead of 35 MB everywhere                           | S          |                                      |
| 27  | Account lockout abuse; forgot-password cooldown; token in logs                   | M          |                                      |
| 28  | Secrets in images, dev dependencies in final images, dev ports on all interfaces | M          |                                      |
| 29  | Accessibility: unlabelled controls, dialogs without focus traps, `window.prompt` | M          | Needs a real audit                   |
| 30  | Frontend tests: there are none                                                   | L          | Playwright for the golden chain      |

## P3: maintainability and presentation

- Split `workspace.tsx`, `workforce.service.ts`, `people.service.ts` and `auth.service.ts`.
- Consolidate the stylesheets; `enterprise-polish.css` has over 1,000 `!important` rules.
- Share email rendering between API and worker.
- Remove the stray tracked `tatus` file: `git rm tatus`. It is a 1.1 MB diff dump. No secrets were found in it.
- Hardcoded marketing claims in `page.tsx`, such as "All systems operational".
- Pagination on the unbounded lists.

## P4: speculative

Assumption registers, related-condition grouping, approval delegation, training and redeployment decision types, SSO, billing. Do not start these before the items above.
