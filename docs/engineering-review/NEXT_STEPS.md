# Next steps

## Before anything else

1. **Review the working tree.** Nothing is committed. Your earlier edits and this review's changes are mixed in `workforce-planning.tsx` and `workspace.tsx`.
2. **Browser-test the web app,** since no check here exercised it. Sign in as `maya@`, `aaron@` and `elena@northstar.local`, and walk a plan through submit, approve and the Decision trace panel. Check that a Department Executive has no broken pages after losing individual records, and that session expiry returns to sign-in.
3. **Apply the migration to your demo database** with `pnpm db:deploy`. It only renames indexes and one foreign key. The app works without it, but `prisma migrate status` will report it as pending.
4. **Test email for real.** Trigger an invitation with Mailpit running, because Nodemailer 10 and the worker changes have only been tested with mocks or by type checks.
5. **Reconfirm your demo script.** Executives no longer see individual records, and a plan's author can no longer approve it. The Learning Guide's viva answers are still right about HR, but check any demo that has one Executive create and approve a plan.

## Demo impact to check: engagement

- **HR's live view is gone.** While a pulse is open, HR and Executives see only the response count and "Results are hidden until this pulse closes."
- **Northstar after a reseed:** a closed "Release readiness check-in" pulse gives a real trend for organization and Engineering Executives (n=6, average 3.83), verified through the API on a disposable database. Your demo database has not been reseeded, so it does not have this pulse yet.
- **Harborline:** its only pulse is open, so its engagement trend is empty.
- **User docs:** `docs/product/USER_MANUAL.md` line 224 and `docs/product/FEATURE_GUIDE.md` line 105 describe results as protected by the threshold only. They were left for you, as the manual holds your edits.

## Decisions needed from you

| Decision                                                         | Options                                                                    |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Should Executives keep the people directory?                     | Keep as is, or reduce to aggregates (the matrix is ambiguous)              |
| Should every job opening require approved demand?                | Require it, or allow it and surface a data-quality condition (recommended) |
| Should a plan's named owner be blocked from approving?           | Currently allowed                                                          |
| Should one-seat openings allow a backup offer?                   | Currently no                                                               |
| Where does scheduled work run on the free hosting topology?      | Needed for future-starter activation and insight evaluation                |
| Reseed the demo database, and add a closed pulse for Harborline? | Your call. Reseeding also needs the pending migration decision             |
| Where do encrypted off-site backups live?                        | May involve a recurring cost                                               |

## Recommended order of work

1. User enumeration (backlog item 6).
2. Frontend error handling, with a Playwright test of the golden chain.
3. Recorded outcome review (M, additive migration), then the Executive decision queue.
4. Joins and exits reconciliation, and hiring target by seats.
5. Shared authorization policy layer.
6. Production backup and restore, then an independent penetration test.

Full detail is in `PRIORITIZED_BACKLOG.md`.

## Continuing safely

Use a disposable database for anything that writes. E2E creates and drops its own schema, but point it at a throwaway server anyway:

```powershell
docker run -d --rm --name citisphere-audit-pg -e POSTGRES_PASSWORD=audit -e POSTGRES_USER=audit -e POSTGRES_DB=audit -p 127.0.0.1:55432:5432 --tmpfs /var/lib/postgresql/data postgres:17-alpine
$env:TEST_DATABASE_URL = 'postgresql://audit:audit@127.0.0.1:55432/audit'
pnpm test:e2e
docker stop citisphere-audit-pg
```

Without `TEST_DATABASE_URL`, E2E derives its schema from `DATABASE_URL` in `.env`, which is your local demo database. It uses a separate schema there and refuses non-local hosts.

Keep these rules: write a failing API-level test first for any authorization or concurrency change, keep `pnpm test:e2e` passing at least three times in a row for concurrency work, and do not seed or reset anything but a disposable database.
