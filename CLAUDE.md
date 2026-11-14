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
pnpm test:e2e      # run 3 times in a row for concurrency work
docker stop citisphere-audit-pg
```

Without `TEST_DATABASE_URL`, E2E falls back to `DATABASE_URL` in `.env` (the local demo DB, separate schema). Always set it.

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

## Documentation map

- Current record: `docs/engineering-review/README.md` (index) and:
  - `PROJECT_HANDOFF.md` — full context, start here
  - `RESUME_INSTRUCTIONS.md` — exact resume sequence
  - `ARCHITECTURE_AUDIT.md`, `SECURITY_REVIEW.md`, `VERIFICATION_REPORT.md`, `PRIORITIZED_BACKLOG.md`, `PRODUCT_GAP_ANALYSIS.md`, `MATURITY_SCORECARD.md`, `IMPLEMENTATION_LOG.md`, `NEXT_STEPS.md`
- Product: `docs/PRODUCT_ACCESS_MATRIX.md`, `docs/PRODUCT_WORKFLOW.md`, `docs/USER_MANUAL.md`, `docs/DEMO_ACCOUNTS.md`, `PROJECT_OVERVIEW.md`, `PRODUCT_MASTER_PLAN.md`
- Source briefs: `docs/Pasted text (2).txt` (Learning Guide), `docs/Pasted text(20261106-094130).txt` (Product Expansion direction)
- Dated snapshots (stale, do not trust counts): `docs/IMPLEMENTATION_STATUS.md`, `docs/TECHNICAL_RELEASE_EVIDENCE.md`

## UI redesign (in progress)

The redesign lives in `apps/web/app/ledger/` and `app/cl-*.css` (tokens in `cl-tokens.css`, routes under `/app`). Palette: Navy, Warm Cream, Coral (secondary Sage, Tomato); token names in `cl-tokens.css` are legacy (`--cl-plum` is Navy). Every sidebar item for all three roles is now a native page under `/app` (routes in `apps/web/app/app/`; shared table/loader helpers in `ledger/data-view.tsx`; role pages in `ledger/employee-pages.tsx` and `ledger/organisation-pages.tsx`). Most pages are read-only: only HR leave decisions (`/app/time-leave`) write. Editing, check-in, payroll preparation, recruitment stages and similar actions still open the classic hash-routed workspace through each page's "…in classic" link. The classic workspace shares the palette (overrides live in the stylesheets and the `cl-sidebar` layer in `calm-ledger.css`) and is covered by `classic-accessibility.spec.ts`; the native pages by `role-pages.spec.ts`. Start the preview web server from PowerShell, not Git Bash (it mangles `/api/citisphere`). Official logo: `public/citisphere-logo.png` (transparent; source in `docs/design/brand/`). Design, security follow-ups, migration review and browser-test notes are in `docs/design/` (start with `PHASE1_DESIGN_PROPOSAL.md` and `BROWSER_TESTING.md`). Browser tests run only against a disposable database. Skills for this repo: `efficient-engineering` (scoping, verification, short reports) and `production-web-engineering` (quality checklist), both in `.claude/skills/`.

## Resuming unfinished work

Follow `docs/engineering-review/RESUME_INSTRUCTIONS.md` for the security and product backlog; user enumeration, engagement anonymity and the payroll and upload fixes are already done (see git log and `docs/design/SECURITY_FOLLOWUPS.md`). Four product decisions are PENDING (see handoff section 14); do not treat current behaviour as final policy.
