# Moving the CitiSphere backend from NestJS to Java

The Java backend lives in `apps/api-java` (Spring Boot 3, Java 17, PostgreSQL via the shared Prisma schema). `apps/api` (NestJS) keeps serving the web app
until each module has been ported and tested, because the web app talks to the NestJS API through cookie sessions, email codes and
about 190 routes that the Java side does not expose yet.

## Done

The Java project reads the existing database: 54 entities and 42 enums are generated from `apps/api/prisma/schema.prisma` by
`apps/api-java/tools/generate_entities.py`, so there is one schema and one set of ids. Ported so far (auth, part 1):
cookie-session filter (`citisphere_session`, sha256-hashed tokens, 7-day TTL, last-seen refresh), Argon2id login with the same
lockout and one-message failure rule, email-code MFA (issue, verify, resend with cooldown and guess budget), `me`, sessions, revoke,
logout, origin check, tenant filter, error bodies in the shape the web app parses. Tests: `AuthServiceTest`, `SessionTokensTest`.
Compiles and passes its 8 unit tests (`mvn verify`); not yet run against the database. The earlier hand-written uuid/Flyway/JWT slice was removed.

## Still missing in auth

Activation and invitations, forgot/reset password (including the decoy challenges), change password, MFA preference, email
verification, and the `@Throttle` rate limits.

## What the web app expects (all contract points below are already followed by the ported routes)

1. Cookie session, `/auth/me`, `/auth/logout`, origin check in production.
2. Email codes: `/auth/login` returns a challenge; `/auth/login/verify` and `/auth/login/resend` complete it.
3. Same response shapes: the web types in `apps/web/app/features/*/types.ts` are the contract; port each module against them.

## Module order (NestJS lines, routes)

Port in this order; each step should end with the web area working against Java and its tests green.

| Step | Module                                                                        | Lines | Routes |
| ---- | ----------------------------------------------------------------------------- | ----- | ------ |
| 1    | auth (cookie session, OTP, MFA, reset, invitations)                           | 1569  | 21     |
| 2    | organization, people (employee records, contact, employment)                  | 1675  | 27     |
| 3    | leave (finish: holidays, policies admin, attendance link)                     | 623   | 13     |
| 4    | dashboard, notifications, search, audit                                       | 664   | 7      |
| 5    | payroll, hr-operations, benefits, policies, service-requests                  | 1252  | 24     |
| 6    | talent, recruitment, engagement                                               | 1595  | 26     |
| 7    | workforce, workforce-plans, scenarios, insights                               | 4315  | 54     |
| 8    | platform, subscriptions, webhooks, email-operations, storage, access-requests | 1415  | 21     |

## Rules for each ported module

- Keep the role, scope and separation-of-duties rules exactly as in the NestJS service; copy the NestJS spec cases into JUnit first.
- Add the Flyway migration for the module's tables from `apps/api/prisma/schema.prisma` (54 models in total).
- Switch the web proxy (`API_PROXY_TARGET`) to Java only when every route the web area uses exists, then run the Playwright suite.
- Retire `apps/api` last, after the end-to-end suite passes against Java.

## Status (2026-12-07): all modules ported, awaiting first full compile

Ported in apps/api-java: auth, organization, people and invitations, leave, notifications, audit, search, subscriptions, payroll, HR operations, benefits, policies, service requests, dashboard, talent, engagement, recruitment (including convert-to-employee), webhooks (signed, SSRF-guarded), operations (/health, /ready, /metrics with request metrics filter), access requests, email delivery, platform operator, storage (local driver), workforce (shifts, history, facts), workforce plans (approval with separation of duties, outcome trace), scenarios, and insights (workforce summary, CSV report, history, explainable rules).

Not yet done: S3 storage driver, @Throttle-style rate limits on public endpoints, JUnit ports of the remaining NestJS specs, hybrid path-based proxy in apps/web, and the e2e parity run. Do not delete apps/api until that run passes.

Verify on your machine: `cd apps/api-java; mvn verify`, fix compiler errors, run with PORT different from the NestJS API, then log in and exercise each module.

## Update (2026-12-08)

Added since the status above: embedded email-outbox sender (`emaildelivery/EmailDeliveryWorker`, enabled by `EMAIL_DELIVERY_MODE=embedded`), S3 storage driver, request-metrics filter, rate limiter, JUnit ports (statutory tax, webhook signing, shifts, file signatures, upload guard, email rendering), and smoke scripts (`scripts/smoke-reads.ps1`, `scripts/smoke-writes.ps1`). `pnpm dev:java` starts the API and website together.

Remaining before `apps/api` can be retired: click-through of write flows in the browser, the Playwright e2e suite against the Java API, and a review of any NestJS route without a Java counterpart.
