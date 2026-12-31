# Java API architecture

`apps/api-java` is a Spring Boot modular monolith. One deployable, one database, one package per business feature.

## Layout

```
com.citisphere.core
├── <feature>/            profile, attendance, documents, lifecycle, leave, payroll, recruitment, planning, insights, talent, ...
│   ├── XController       HTTP only: routes, request parsing, the signed-in user, one call into the service
│   └── XService          rules, permissions, transactions, queries
├── common/               Db helper, Body parser, Rows, OrgTime (organization calendar), errors, audit writer, notifier, outbox
├── security/             session filter, current user, origin check
├── access/               role and scope checks shared by every feature
├── tenant/               organization scoping applied to every query
├── ratelimit/            per-IP request limits
├── storage/              local and S3 document storage
├── emaildelivery/        outbox worker and email templates
└── domain/, repository/  JPA entities and repositories used by auth and people
```

## Rules

1. A controller never touches the database, the audit log, storage or the outbox. It reads the request, takes the signed-in user from `CurrentUser`, and returns what its service returns.
2. A service never declares routes.
3. Every query is scoped by `organizationId`, and every sensitive action checks role and scope in the service, not in the UI.
4. Responses keep the exact shape the web app reads (`apps/web/app/api.ts`).

`ArchitectureTest` fails the build when rule 1 or 2 is broken.

## Known debt, in the order it will be paid

1. Services still hold their SQL inline. Largest: `RecruitmentService` (~580 lines), `WorkforcePlansService`, `InsightsService`, `LifecycleService`. Next step is a `XRepository` per feature for the queries, and splitting `RecruitmentService` into jobs, candidates/applications and hiring demand.
2. Two persistence styles: auth and people use JPA entities, everything else uses the `Db` helper with SQL. Pick one per feature and stop mixing; `domain/` and `repository/` are the oldest part of the codebase and should move into the feature that owns them.
3. A few services still read the signed-in user themselves (`Access.currentHr()` and a handful of `CurrentUser.require()` calls in `InsightsService`, `WorkforcePlansService`, `ShiftsService`, `RecruitmentService`, `EmailDeliveryService`) instead of taking it as a parameter.
4. Comments that say "ported from ...ts" go away when `apps/api` (NestJS) is deleted.
