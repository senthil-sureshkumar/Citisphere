# Resume instructions for a fresh Claude Code session

Follow in order. Do not repeat the audit; it is done and documented. Project root: `D:\Projects\Citisphere`.

## Step 0 — Orient (read-only, 10 minutes)

1. Read `CLAUDE.md`, then `docs/engineering-review/PROJECT_HANDOFF.md`.
2. Skim `PRIORITIZED_BACKLOG.md` (open work) and `SECURITY_REVIEW.md` (open findings). Open the others only when a task needs them.
3. Do **not** read `.env`, `backups/`, or any secret file.

## Step 1 — Check the working tree before touching anything

```powershell
git branch --show-current          # expect: main
git log --oneline -1               # expect: ff81e31 fix: finalize CitiSphere public UI polish
git status --short                 # expect 75 entries at the end of the live engagement results session; docs/engineering-review/ is one untracked entry
git diff --stat | Select-Object -Last 3
```

- If the tree is **larger** than expected, the user has made edits since the handoff: treat them as theirs, ask before building on them.
- If the tree is **smaller** (someone committed or reset), stop and ask the user. Do not reconstruct anything.
- `tatus` must still be tracked and untouched.
- Never run `git reset`, `clean`, `checkout -- .`, `stash`, commit, push, or deploy unless the user asks.

## Step 2 — Re-establish the baseline on a disposable database

```powershell
docker run -d --rm --name citisphere-audit-pg -e POSTGRES_PASSWORD=audit -e POSTGRES_USER=audit -e POSTGRES_DB=audit -p 127.0.0.1:55432:5432 --tmpfs /var/lib/postgresql/data postgres:17-alpine
$env:TEST_DATABASE_URL = 'postgresql://audit:audit@127.0.0.1:55432/audit'
pnpm install --frozen-lockfile
pnpm format:check; pnpm lint; pnpm typecheck; pnpm test; pnpm audit --prod; pnpm build
pnpm test:e2e
```

Expected (last run in the live engagement results session, 2026-11-06): 210 unit tests pass, 90 E2E tests pass, no production advisories. If numbers differ, record the real numbers in `VERIFICATION_REPORT.md` before any new work. `TEST_DATABASE_URL` must be set every time; never rely on the `.env` fallback. Stop the container when done: `docker stop citisphere-audit-pg`.

Also re-run `pnpm deploy:verify`, since `verify-deployment-config.ps1` changed seconds after its reported pass.

## Step 3 — Implement in this order

For each item: write a failing API-level or component test first, make the smallest change, run the full gate in Step 2, run `pnpm test:e2e` three times in a row for anything concurrent, then update `IMPLEMENTATION_LOG.md`, `SECURITY_REVIEW.md` and `PRIORITIZED_BACKLOG.md`.

1. **Engagement anonymity: done.** Date-range and live-polling leaks are fixed. Residual P3 items are in backlog item 1. Do not start item 2 until the user says so.
2. **User enumeration** (backlog 6, M). One lockout message, dummy Argon2 verify for unknown users, decoy challenges, uniform reset-resend responses.
3. **Frontend error handling** (backlog 2, M). Make branding, notifications and `/me` non-fatal; keep the shell and unsaved forms on refresh failure.
4. **Browser test of the flagship flow.** Add Playwright (free, open source). Cover `maya@`, `aaron@`, `elena@northstar.local` (see `docs/DEMO_ACCOUNTS.md`): create -> submit -> approve (author blocked) -> decision trace; session-expiry redirect; Executive pages after individual-record removal; personal workspace containment.
5. **Runtime check of upgraded dependencies.** Run the web app in a browser (Next 16.4.5), run `apps/worker`, and send real mail through Mailpit (Nodemailer 10). Record results as evidence, including failures.
6. **Outcome reviews and Executive decision queue** (backlog 9-10). Needs one additive migration. Test the migration on an empty disposable DB, run the drift check, and do not apply it to the demo DB.
7. **Workforce metric reconciliation** (backlog 3, 5, 14, 15): joins/exits vs headcount, seats vs openings, metric lineage, unknown-is-not-cleared. Review demo data impact first.
8. **Authorization policy consolidation** (backlog 17, L). Introduce one policy layer and migrate services one at a time, with the existing E2E suites as the safety net.
9. **Backup, restore and deployment readiness** (backlog 7-8). Needs the user's infrastructure decisions (PROJECT_HANDOFF section 15). No paid services or deploys without explicit approval.

## Step 4 — Things to ask the user, not decide

- The four pending policy decisions (PROJECT_HANDOFF section 14): plan-owner approval, backup offers over capacity, Executive directory scope, openings without demand.
- Where scheduled work runs; where off-site backups live; whether to apply the pending migration to the demo DB; whether to commit.
- Any change that would alter demo numbers or the demo script.

## Step 5 — Working style

- Explain what you change and why; prefer debugging practice and small steps over large code dumps.
- State "not verified" for anything you did not run. Never claim a browser, SMTP, Docker or hosted behaviour without running it.
- Keep `CLAUDE.md` short. Put detail in `docs/engineering-review/`.
- Before finishing a session: re-run the gate, update the three records above, and report the git status delta.
