# CitiSphere repo map

Read this before searching. Counts as of 2026-11-25; the code wins if they differ.

## Layout

- `apps/api` NestJS 11 + Prisma 7. Feature modules in `src/`: audit, auth, benefits, dashboard, email-operations, engagement, hr-operations, insights, leave, notifications, operations, organization, payroll, people, platform, policies, prisma, recruitment, scenarios, search, service-requests, storage, subscriptions, talent, workforce, workforce-plans. Schema `prisma/schema.prisma`, migrations `prisma/migrations`, seed `prisma/seed.ts`.
- `apps/web` Next.js 16 (client-rendered; same-origin proxy `/api/citisphere`). Two UIs:
  - New shell: routes `app/app/<page>/page.tsx` (20 route folders), components in `app/ledger/` (33 files; shell `app-shell.tsx`, nav `nav.ts`, states `states.tsx`, shared data helper `data-view.tsx`).
  - Classic workspace (all write actions): `app/workspace.tsx` (shell, session, dashboard load) plus feature files `app/*.tsx` (e.g. `workforce-planning.tsx`, `scenario-planning.tsx`, `payroll-workflow.tsx`). API client and session in `app/api.ts`.
  - Styles: tokens `app/cl-tokens.css` (single source); new-shell CSS `cl-overview.css`, `cl-decisions.css`; legacy layers `globals.css`, `product-system.css`, `enterprise-polish.css`, `calm-ledger.css`, `ux-cleanup.css`, `talent-lifecycle.css`. Grep these, never open whole.
  - Browser tests: `e2e/` (15 specs, helpers in `e2e/support/`).
- `apps/worker/src/main.ts` email-outbox poller. `packages/contracts` shared types. `packages/ui` small shared UI.
- `infrastructure/` Docker, scripts, monitoring. `docs/engineering-review/` current record; `docs/design/` design notes and screenshots (images: do not read unless asked).

## Where to start

- UI bug in new pages: `ledger/<page>.tsx` then its `app/app/<route>/page.tsx`.
- UI bug in classic screens or sign-in/session: `workspace.tsx`, `api.ts`.
- API behaviour: `apps/api/src/<module>/*.service.ts`; auth/RBAC in `auth/`.
- Invariants and restrictions: `CLAUDE.md`.
