# CitiSphere repo map

Read this before searching. Counts as of 2026-11-25; the code wins if they differ.

## Layout

- `apps/api` NestJS 11 + Prisma 7. Feature modules in `src/`: audit, auth, benefits, dashboard, email-operations, engagement, hr-operations, insights, leave, notifications, operations, organization, payroll, people, platform, policies, prisma, recruitment, scenarios, search, service-requests, storage, subscriptions, talent, workforce, workforce-plans. Schema `prisma/schema.prisma`, migrations `prisma/migrations`, seed `prisma/seed.ts`.
- `apps/api-java` Spring Boot 3.3 / Java 17 implementation of the same API on the same database (`src/main/java/com/citisphere/core/<feature>`): a thin `XController` and an `XService` per feature, raw SQL through `common/Db`, layering rules enforced by `ArchitectureTest`, tests in `src/test`, smoke scripts in `scripts/`. Layout and rules: `docs/development/JAVA_ARCHITECTURE.md`. Prisma stays the schema owner; `tools/generate_entities.py` regenerates the JPA entities.
- `apps/web` Next.js 16 (client-rendered; same-origin proxy `/api/citisphere`). One workspace:
  - Classic workspace (all write actions): `app/workspace.tsx` (shell, session, dashboard load) plus feature files `app/*.tsx` (e.g. `workforce-planning.tsx`, `scenario-planning.tsx`, `payroll-workflow.tsx`). API client and session in `app/api.ts`.
  - Styles: `app/workspace-shell.css` (logo, light sidebar, retry chip); layers `globals.css`, `product-system.css`, `enterprise-polish.css`, `ux-cleanup.css`, `talent-lifecycle.css`. Grep these, never open whole.
  - Browser tests: `e2e/` (3 specs, helpers in `e2e/support/`).
- `apps/worker/src/main.ts` email-outbox poller. `packages/contracts` shared types. `packages/ui` small shared UI.
- `infrastructure/` Docker, scripts, monitoring. `docs/engineering-review/` current record; `docs/product/PROJECT_OVERVIEW.md` and `docs/product/PRODUCT_MASTER_PLAN.md` product overview and roadmap; `docs/design/` design notes and screenshots.

## Where to start

- UI bug in classic screens or sign-in/session: `workspace.tsx`, `api.ts`.
- API behaviour: `apps/api/src/<module>/*.service.ts`; auth/RBAC in `auth/`.
- Invariants and restrictions: `CLAUDE.md`.
