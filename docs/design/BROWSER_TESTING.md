# Browser tests (Playwright)

The suite lives in `apps/web/e2e`. It starts the real API (`apps/api/dist`) and the Next.js app against a **disposable** PostgreSQL database, signs in through the real form, and checks the new `/app` slice, role access, responsive behaviour and the existing classic flagship view.

## Rules

- Never point the suite at the demo database. `playwright.config.ts` and the global setup refuse anything that is not on this machine, whose database name does not contain `audit`, `e2e` or `test`, or that uses port 5432.
- The suite runs `prisma migrate deploy` and `prisma db seed` against that database before the tests (both are repeatable). The seed contains fictional data only.
- Sign-in is limited to 8 attempts per minute per address, so each account signs in through the form once per run and later tests reuse its session (`e2e/support/accounts.ts`). A page holds one account; use `browser.newContext()` for a second one. If a run fails with 429 responses, wait a minute and run it again.

## Run

```bash
docker run -d --rm --name citisphere-audit-pg -e POSTGRES_PASSWORD=audit -e POSTGRES_USER=audit -e POSTGRES_DB=audit -p 127.0.0.1:55432:5432 --tmpfs /var/lib/postgresql/data postgres:17-alpine
pnpm --filter @citisphere/api build
E2E_DATABASE_URL=postgresql://audit:audit@127.0.0.1:55432/audit pnpm --filter @citisphere/web test:e2e
docker stop citisphere-audit-pg
```

On PowerShell set `$env:E2E_DATABASE_URL = '...'` first. Ports used: API 4100, web 3100.

## Browsers

Locally the suite uses the installed Google Chrome (`channel: 'chrome'`), so nothing is downloaded. In CI (`CI=true`) it uses Playwright's Chromium: run `pnpm --filter @citisphere/web exec playwright install chromium` once.

## What is covered

| File                             | Covers                                                                                                                                                                                                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `decision-thread-model.spec.ts`  | The nine stages and their states from plan and trace data (no browser)                                                                                                                                                                                                     |
| `authentication.spec.ts`         | Deep link while signed out returns after sign-in, wrong password, return address outside `/app` ignored                                                                                                                                                                    |
| `hr-slice.spec.ts`               | HR navigation, attendance "No records", queue, plan thread, unlinked insight, deep link and reload, not-found                                                                                                                                                              |
| `role-access.spec.ts`            | Employee and Executive access, API enforcement behind the UI                                                                                                                                                                                                               |
| `responsive-and-classic.spec.ts` | Phone, tablet and desktop layouts, no sideways scroll, and the existing classic decision trace                                                                                                                                                                             |
| `decision-thread-states.spec.ts` | Draft, submitted and blocked-approval threads from plans created through the API                                                                                                                                                                                           |
| `keyboard-and-focus.spec.ts`     | Keyboard order, visible focus ring, skip link, mobile menu focus return, landmarks, titles, thread semantics                                                                                                                                                               |
| `document-upload.spec.ts`        | A 12 MB upload through the web proxy succeeds; 26 MB is refused with 413                                                                                                                                                                                                   |
| `accessibility.spec.ts`          | axe-core WCAG 2.2 AA scan of the overview, plans list, plan detail with thread, not-found state, open menu, draft and blocked threads at 1440, 820 and 390 px, plus a check that the harness detects a known violation. Automated only; it does not replace manual testing |
