# CitiSphere — Claude Code project memory

Keep this file short. Detail lives in `docs/engineering-review/`. If this file and the code disagree, the code wins; if older docs and `docs/engineering-review/` disagree, the review wins.

## What this is

CitiSphere is a multi-tenant workforce decision system, not a generic HRMS. The flagship chain shows why a staffing decision was needed, who approved it, how it was executed and whether it worked:

`Evidence (effective-dated facts) -> Insight -> Scenario -> Workforce Plan -> Approval -> Recruitment Demand -> Job Opening -> Hire -> Measured outcome (GET /workforce-plans/:id/trace)`

Level today: **controlled alpha, about 2.7/5.** Fine for demos with fictional data. **Not ready for real employee data.**

## Stack and layout

- pnpm 11 workspaces, Node >=22.18, PostgreSQL 17.
- `apps/api` NestJS 11 + Prisma 7 (pg driver adapter). `apps/web` Next.js 16.4.5 / React 19 (client-rendered, same-origin proxy `/api/citisphere`). `apps/worker` email-outbox poller. `packages/contracts`, `packages/ui` (tiny). `infrastructure/` Docker, scripts, monitoring.
- Roles: `EMPLOYEE`, `HR`, `EXECUTIVE`. Scopes: `SELF`, `DEPARTMENT`, `ORGANIZATION`. No CEO/HOD roles.

## Invariants — never break these

1. Every query is tenant-scoped by `auth.organizationId` from the session. Isolation is application-level (no RLS), so one missed filter is a cross-tenant leak.
2. Executives get aggregates only: no individual pay, reviews, goals, leave, attendance, lifecycle plans, assets, expenses or named work items. Payroll run totals only.
3. Separation of duties: nobody who created, edited or submitted a plan may approve it; payroll preparer cannot approve the run; HR cannot decide their own leave/expense/review while another active HR exists (`auth/independent-decision.ts`).
4. Recruitment demand exists only for approved plans with a positive gap. Offers reserve seats. Capacity transitions run in Serializable transactions.
5. Workforce history never fabricates: if coverage is incomplete, report `complete: false` / "unverified", never zeros. Engagement results appear only after a pulse closes and meets its threshold; while open, only the count.
6. `EmailOutbox` is written in the same transaction as the business change. Sensitive payloads are redacted on permanent failure.
7. Authorization or concurrency change = write a failing API-level E2E test first.

## Commands

```powershell
pnpm install --frozen-lockfile
pnpm format:check; pnpm lint; pnpm typecheck; pnpm test; pnpm audit --prod; pnpm build
```

E2E and anything that writes: **disposable database only.**

```powershell
docker run -d --rm --name citisphere-audit-pg -e POSTGRES_PASSWORD=audit -e POSTGRES_USER=audit -e POSTGRES_DB=audit -p 127.0.0.1:55432:5432 --tmpfs /var/lib/postgresql/data postgres:17-alpine
$env:TEST_DATABASE_URL = 'postgresql://audit:audit@127.0.0.1:55432/audit'
pnpm test:e2e      # root script = API Jest E2E; run 3 times in a row for concurrency work
docker stop citisphere-audit-pg
```

Browser tests (Playwright, real Chrome, owns ports 3100/4100, stop any local preview first):

```powershell
$env:E2E_DATABASE_URL = 'postgresql://audit:audit@127.0.0.1:55432/audit'
pnpm --filter @citisphere/web test:e2e
```

Without `TEST_DATABASE_URL`, E2E falls back to `DATABASE_URL` in `.env` (the local demo DB, separate schema). Always set it.

## Working method

1. Read only what the task touches: Grep for the exact symbol, then read those lines. Never re-read an unchanged file.
2. State the plan in a few lines, then make the smallest correct change that matches the code around it.
3. Run the narrowest check first (one spec or package), then the wider gate the change warrants.
4. Finish with: files changed, checks run and their results, what was not run, open issues. Do not recap earlier turns.
5. Use a subagent only for independent work whose output would flood the main context; otherwise work directly.

## Token rules (large files)

Never open these whole; grep for the selector or symbol and read a range: `apps/web/app/globals.css` (15k lines), `enterprise-polish.css` (7.8k), `product-system.css` (5.3k), `workspace.tsx` (2k), `page.tsx` (1.4k). Do not read `PROJECT_REVIEW_2026-11-09.md` (36 KB) or `PROJECT_HANDOFF.md` (26 KB) unless the task needs them. Start from `docs/REPO_MAP.md`. Summarise long command output instead of pasting it.

## Database and migrations

- Additive migrations only. Never edit or rename an applied migration. No structural change without discussion.
- Never run `db:deploy`, `db:migrate` or `db:seed` against the demo database (also an `ask` rule in `.claude/settings.json`).
- Anything that writes uses a disposable PostgreSQL: `TEST_DATABASE_URL` for API E2E, `E2E_DATABASE_URL` for browser tests.

## Testing

- `pnpm test` is unit. Root `pnpm test:e2e` is the API Jest E2E. Browser tests are `pnpm --filter @citisphere/web test:e2e`.
- Authorization or concurrency change: failing API-level E2E first (invariant 7). Say "not run" for any check you did not run.

## UI direction

Single workspace (the classic one, upgraded in place) in the **light Graphite & Indigo** palette (refined 2026-11-27): primary `#4F46E5` (hover `#4338CA`, tint `#EEF2FF`, text on tint `#3730A3`), ink `#111827`, muted `#5F6877` (darkened from `#6B7280` so it passes 4.5:1 on the tint and inset backgrounds), canvas `#F8FAFC`, white surfaces, border `#E2E8F0`, inset `#F1F5F9`; status pairs: success `#15803D/#DCFCE7`, warning `#B45309/#FEF3C7`, danger `#B91C1C/#FEE2E2`, info `#3730A3/#E0E7FF`. Indigo only on actions and the current location; amber, green and red only as status, always with an icon and text. Light sidebar, solid white cards, Inter with Space Grotesk headings. Shell styles are in `apps/web/app/workspace-shell.css`; the rest is in `globals.css`, `enterprise-polish.css`, `product-system.css`, `ux-cleanup.css` and `talent-lifecycle.css`. The separate `/app` interface was removed on 2026-11-27. Ask before changing the palette. Add no new `!important`. Not yet applied: dark mode.

## Hard restrictions

- Do NOT `git reset`, `git clean`, `git checkout -- .`, `git stash`, commit, push or deploy unless the user explicitly asks. The working tree usually holds uncommitted work from the user and earlier sessions; check `git status` and never discard it.
- Do NOT run `pnpm db:deploy`, `db:migrate`, `db:seed`, restore or any write against the demo database. `202611060001_normalize_constraint_names` is intentionally unapplied there; the user decides.
- Do NOT delete the tracked `tatus` file (1.1 MB stray diff dump); removal is the user's call.
- Never read, print or commit `.env`, `backups/`, or `production.env.example` values. No secrets in docs, logs or replies.
- No paid API calls, purchases, social posts or production deploys without approval.

## Conventions

- Prettier + ESLint (web only) must pass. Prefer small diffs, additive migrations, no structural DB change without discussion.
- Explain code and keep the user in the loop; this user is learning and wants an engineering partner, not code dumps.
- Do not claim runtime behaviour you did not run. Say "not verified".
- Do not change unrelated behaviour. No drive-by refactor or new dependency without a one-line reason.

## Documentation map

- Code map: `docs/REPO_MAP.md` (read first when locating code)
- Current record: `docs/engineering-review/README.md` (index) and:
  - `PROJECT_HANDOFF.md` — full context, start here
  - `RESUME_INSTRUCTIONS.md` — exact resume sequence
  - `ARCHITECTURE_AUDIT.md`, `SECURITY_REVIEW.md`, `VERIFICATION_REPORT.md`, `PRIORITIZED_BACKLOG.md`, `PRODUCT_GAP_ANALYSIS.md`, `MATURITY_SCORECARD.md`, `IMPLEMENTATION_LOG.md`, `NEXT_STEPS.md`
- Product: `docs/PRODUCT_ACCESS_MATRIX.md`, `docs/PRODUCT_WORKFLOW.md`, `docs/USER_MANUAL.md`, `docs/DEMO_ACCOUNTS.md`, `docs/PROJECT_OVERVIEW.md`, `docs/PRODUCT_MASTER_PLAN.md`
- Source briefs: `docs/Pasted text (2).txt` (Learning Guide), `docs/Pasted text(20261106-094130).txt` (Product Expansion direction)
- Dated snapshots (stale, do not trust counts): `docs/IMPLEMENTATION_STATUS.md`, `docs/TECHNICAL_RELEASE_EVIDENCE.md`

## Status and resuming

Branch `hardening/nov-2026`, nothing pushed. Controlled alpha. Done and pending lists, the local-preview recipe and approvals still owed are in `docs/engineering-review/STATUS_2026-11-14.md`; the security and product backlog resumes via `docs/engineering-review/RESUME_INSTRUCTIONS.md`.
