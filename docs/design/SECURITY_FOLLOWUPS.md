# Security follow-ups

Date: 2026-11-12. Status: investigation notes and one implemented fix (document deletion). Nothing below changes the authorization model. Evidence labels: **Verified** = read in code or run; **Not verified** = no check possible here.

## 1. Document deletion by employees (implemented)

**Problem.** `WorkforceService.deleteDocument` let an employee delete any document attached to their own record, including documents HR issued (contracts, payroll letters). The table did not record who uploaded a document.

**Migration** `apps/api/prisma/migrations/202611120001_document_uploader`:

```sql
ALTER TABLE "EmployeeDocument" ADD COLUMN "uploadedByUserId" TEXT;
ALTER TABLE "EmployeeDocument"
  ADD CONSTRAINT "EmployeeDocument_uploadedByUserId_fkey"
  FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```

- Additive and nullable. No data is rewritten, no table is locked beyond the metadata change, and no file in storage is touched.
- **No backfill.** Existing rows keep `NULL`, meaning "provenance unknown". I did not infer an uploader from the audit log: `EMPLOYEE_DOCUMENT_ADDED` entries exist, but the log is a separate record that can be incomplete, and the instruction was not to invent identities. If you later want a backfill from audit evidence, it should be a separate reviewed one-off script that reports how many rows it could and could not attribute.
- `ON DELETE SET NULL`: if an uploader's user row is ever removed, the document does not disappear; its provenance becomes unknown, which is the conservative state.
- Verified: after `prisma migrate deploy` on a disposable database, `prisma migrate diff --from-config-datasource --to-schema` reported no difference. The migration was applied only to the disposable database; the demo database was not touched and still needs `pnpm db:deploy` when you choose (it now has two unapplied migrations: this one and `202611060001_normalize_constraint_names`).

**Rule** (`workforce.service.ts`, `deleteDocument`): HR with organization scope may delete any document in the organization; an employee may delete a document only if it is on their own record **and** `uploadedByUserId` equals their user id. Unknown provenance, HR-issued documents, and other people's documents are refused with 403. A document in another organization is still a 404, because the lookup is filtered by `organizationId` before any rule runs. New documents record `auth.userId` as the uploader.

**Regression tests** (`apps/api/test/organizational-scope.e2e.ts`, new group "document deletion follows who uploaded the document"). They failed before the change (3 of 4) and pass now:

1. an employee can delete a document they uploaded themselves;
2. an employee cannot delete a document HR added to their record (403, the row still exists); HR can;
3. a document with no recorded uploader is HR-issued: the employee gets 403, HR can delete it;
4. an Organization Executive gets 403 and HR of another tenant gets 404, and the foreign document still exists.

**Not done (UI):** the employee documents screen still shows a delete button on every document; the API now answers 403 with the message "You cannot delete this document". The new interface should hide the button when `uploadedByUserId` is not the signed-in user's id, as part of rebuilding that screen.

## 2. Account-lockout abuse

- **What happens (verified, `auth.service.ts:310-328`).** Five wrong passwords lock the account for 15 minutes. Failures while locked do not extend the lock. The locked, unknown and wrong-password responses are identical, so lockout is not an enumeration signal.
- **Severity: Medium.** **Exploitability: easy.** Anyone who knows an organization slug and an employee's email can lock that person out every 15 minutes with five requests; the login throttle (8 per minute per address) does not prevent it. It also locks out an HR user at a bad moment. It does not expose data.
- **Mitigation (small to larger):**
  1. Count failures per account **and** source address, and lock only the pair; keep a per-account ceiling much higher (for example 20) before a longer, alerting lock.
  2. Send the account owner an email when a lock starts ("someone failed to sign in five times"), through the existing outbox.
  3. Optional: after a lock, allow a successful password reset (email loop) to clear it. Already true: reset clears the lock.
- **Regression tests to add first (API E2E, `auth-otp.e2e.ts` style):** five bad passwords from address A do not block a correct password from address B; the same five from A block A; the lock does not extend while locked; a correct password after expiry clears the counters; responses before and after the lock are byte-identical.

## 3. In-memory rate limiting

- **What happens (verified).** `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])` with the default in-memory store; sensitive routes override it (login 8 per minute, forgot-password 5, OTP routes). `TRUST_PROXY=true` is set in `render.yaml` and `compose.production.yml`, so the client address comes from the first forwarded hop.
- **Severity: Medium for a single instance, High once there is more than one.** Counters reset on every restart and are per process, so with N instances the effective limit is N times higher and a restart clears it. **Exploitability:** needs no skill, only patience or a deployment event.
- **Not verified:** whether the hosted path (Vercel in front of Render) delivers the real client address as the first forwarded value. If it delivers the proxy's address, every user shares one counter, and the per-address limits become a shared lockout for the whole company. This must be checked on the real deployment before trusting `TRUST_PROXY=true`.
- **Mitigation:** move the throttler storage to Redis (already in Compose; the worker already has a Redis client) using a maintained Nest throttler storage package, or a small Postgres-backed store if Redis is not to be a hard dependency of the API. Keep the in-memory store for tests.
- **Regression tests:** a unit test that two throttler instances sharing one storage share the counter; an E2E that the 9th login in a minute returns 429 and the counter survives constructing a second application instance against the same storage; a deployment check that logs the resolved client address for a request through the real proxy.

## 4. Activation and reset tokens in URLs

- **What happens (verified).** Invitation emails link to `/activate?token=…` (`people.service.ts:103`). The page reads the token from the query string and never removes it from the address bar (`activate/page.tsx`). Tokens are 256-bit random values stored as SHA-256 hashes, expire after 72 hours and are single use. The root page already understands the fragment forms `#activate/<token>` and `#reset-password/<token>` (`page.tsx`), which are not sent to servers; the emailed activation link simply does not use them. `Referrer-Policy` is `strict-origin-when-cross-origin`, so the full URL is not sent to other sites; it is sent, query included, to same-origin requests.
- **Severity: Low to Medium.** **Exploitability:** needs access to a place the URL is recorded: browser history, a shared or synced device, a corporate proxy or access log, a screenshot. With the token an attacker could set the new employee's password before they do (the legitimate user would then notice the invitation is spent).
- **Mitigation:**
  1. Put the token in the URL **fragment** (`/activate#token=…`); fragments are not sent to servers or in referrers. The page reads it and calls `history.replaceState` to clear it. The web side already reads the fragment form, so the change is mainly the email template (API and worker both render it) plus clearing the address after reading; accept both forms for a short period.
  2. Alternatively keep the query form but exchange it on load: `POST /auth/invitations/exchange` returns a short-lived, bound session value and the page removes the token from the URL immediately.
  3. Confirm request logging (API, proxy, Vercel) does not record query strings on `/activate`.
- **Regression tests:** unit test that the rendered invitation URL carries the token in the fragment; Playwright test that after the page loads, `location` has no token; an API test that an old query-form token still works during the transition and is single use.

## 5. Platform operator token in `sessionStorage`

- **What happens (verified).** The platform sign-in returns an HMAC-signed bearer token (valid 2 hours, `platform.service.ts:50-54`) that the page stores in `sessionStorage` (`page.tsx:971,1014`) and sends as an `Authorization` header. The Content-Security-Policy allows `'unsafe-inline'` scripts (`next.config.ts:16`), which Next.js needs for its inline bootstrap without nonces.
- **Severity: Medium** (the platform identity can provision and suspend tenants, so it is the most powerful credential in the system). **Exploitability:** requires a cross-site scripting bug anywhere in the app, which `'unsafe-inline'` would not stop. No such bug was found, and React escapes output, but the token is readable by any script on the page.
- **Mitigation:** issue the platform token as an `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to the platform paths, like the tenant session, and drop the `Authorization` header use for the browser. Separately, move the CSP to per-request nonces (`script-src 'nonce-…' 'strict-dynamic'`) so inline-script injection stops working. The nonce work benefits every role and should be scheduled with the redesign's shell.
- **Regression tests:** an API E2E that the platform login sets an HttpOnly cookie and that the same token is rejected from a different origin; a Playwright test that `sessionStorage` and `localStorage` contain no platform token after sign-in; a header test that the CSP contains no `'unsafe-inline'` for scripts once nonces land.

## 5a. Dependency audit

**Production dependencies (`pnpm audit --prod`): no known vulnerabilities**, before and after every change below.

**Development dependencies (`pnpm audit --dev`): 16 advisories on 2026-11-12 (2 critical, 7 high, 6 moderate, 1 low). After targeted overrides: 3 remain (2 moderate, 1 low), none critical or high.** None involved Playwright or `@axe-core/playwright`; adding either introduced no advisory.

| Package           | Advisories (severity)                                                         | Installed            | Fixed in                 | Parent (dependency path)                                                  | Action                                                                                                                                             |
| ----------------- | ----------------------------------------------------------------------------- | -------------------- | ------------------------ | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `handlebars`      | 3 (2 critical: JavaScript injection through template compilation; 1 moderate) | 4.7.9                | 4.7.10                   | `ts-jest` asks for `^4.7.8`                                               | **Overridden** to `^4.7.10`, inside the parent's range. Resolved 4.7.10. (`ts-jest` 29.4.15 depends on `^4.7.10` itself.)                          |
| `brace-expansion` | 6 (high: recursion denial of service; moderate: quadratic-time expansion)     | 1.1.18, 2.1.4, 5.0.9 | 1.1.21, 2.1.7, 5.0.12    | `minimatch` 3, 9 and 10 (via `jest`, `@nestjs/cli`, `eslint-config-next`) | **Overridden** per major line, each inside its parent's range: `1.1.21`, `2.1.7`, `5.0.12`.                                                        |
| `zod`             | 1 (high: memory exhaustion on very large collections)                         | 4.5.4                | 4.6.6                    | `eslint-config-next` (4.x)                                                | **Overridden** to `^4.6.6` (resolved 4.6.7), same major.                                                                                           |
| `glob`            | 1 (moderate: abort signal bypass)                                             | 10.5.0, 13.0.0       | **14.0.2 only**          | `jest`, `@nestjs/cli`, `ts-jest`                                          | **Not changed.** The fix exists only in a new major; forcing 14 into tools that ask for 10 and 13 is unsafe. Jest 30.5.2 still depends on glob 13. |
| `minimatch`       | 1 (moderate: pattern amplification)                                           | 9.0.9, 10.2.6        | **11.0.1 only**          | same                                                                      | **Not changed**, same reason. `@nestjs/cli` 12 uses minimatch 11, but that is a major upgrade of the Nest CLI.                                     |
| `deepmerge`       | 1 (low: prototype poisoning)                                                  | 4.3.1                | the advisory names 4.3.2 | `@nestjs/cli`, `jest`                                                     | **Not changed.** No 4.3.2 exists on npm (latest is 4.3.1), so there is nothing to install.                                                         |

The five overrides are in `pnpm-workspace.yaml` beside the existing ones, each scoped to the vulnerable range (for example `handlebars@<4.7.10: ^4.7.10`); there is no blanket override and no forced major. Verified afterwards: unit tests, API E2E, builds, lint, typecheck, browser suite and both audits (see the final report).

**Remaining three:** exploitability is low (developer machine and CI only, on repository input). Re-check when `jest`, `@nestjs/cli` or `ts-jest` release versions that depend on glob 14, minimatch 11 or a fixed deepmerge. A non-blocking `pnpm audit --dev` step in CI would surface them.

## 6. Dashboard metrics: measured zero, missing data, unverified history

Fixed in this work: HR attendance showed "0%" when no attendance existed (new `/app` overview and the classic HR Overview). Both now say "No records today" and keep a real rate when records exist; the new overview never converts a failed load into a number (`Metric` takes `null` and shows "Unavailable").

Found, not changed (these are in classic views that will be rebuilt; each should be fixed as it is rebuilt, with the same rule: a missing figure is shown as missing):

| Where                                    | Pattern                                                                          | Risk                                                                                                                                                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `role-overview.tsx` (13 places)          | `responsibility?.x ?? 0`                                                         | If the summary fails to load, people, leave, tasks and open roles all show 0                                                                                                 |
| `employee-home.tsx` (8 places)           | `personal?.x ?? 0` and `0%`                                                      | An unloaded or absent personal summary reads as no leave, no goals, 0% learning                                                                                              |
| `executive-decision-support.tsx:156-158` | joins, exits and approved leave days are summed with `?? 0` and shown as "0 / 0" | The headcount series shows a coverage note when history is incomplete (`range.complete`), but joins/exits and leave do not, so an incomplete history can read as no movement |
| `report-center.tsx:160-223`              | plan counts and `latestHeadcount ?? 0`                                           | A failed plan load shows 0 submitted/approved plans                                                                                                                          |

This is the same distinction invariant 5 in `CLAUDE.md` requires; the new `Metric` and `CoverageBadge`-style handling is the intended replacement.
