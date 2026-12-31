# CitiSphere guide demonstration runbook

This runbook prepares and presents one reliable connected journey. It deliberately avoids unfinished breadth and uses only fictional local data.

## Before the demonstration

1. Open Docker Desktop and wait for **Engine running**.
2. Open PowerShell in `D:\Projects\Citisphere`.
3. Run:

   ```powershell
   pnpm demo:verify
   ```

4. Confirm that the command reports the API, web application, and all three roles as ready.
5. Keep these tabs open:

   - Application: `http://localhost:3000`
   - Email inbox: `http://localhost:8025`
   - API readiness: `http://localhost:4000/api/v1/ready`

The primary company code is `northstar-labs`. Harborline Logistics (`harborline-logistics`) is the independent comparison tenant. The fictional account purposes and role scopes are documented in [DEMO_ACCOUNTS.md](./DEMO_ACCOUNTS.md); use only the repository's local seed-password convention.

## Ten-minute demonstration flow

### 1. Explain the product

Present CitiSphere as an India-first, multi-company people-operations platform. Explain that the demonstration focuses on governed access, connected workflows and company isolation.

### 2. Show the HR workspace

Sign in as `maya@northstar.local` and show:

- the live People Operations dashboard;
- People directory filters and an employee record;
- Organization Structure;
- Company Access and the CSV import preview;
- Attendance and Leave administration.

### 3. Demonstrate account activation

From **Company Access**, invite a fictional employee. Open Mailpit, select the activation message, and follow the activation link. The user creates their own password; CitiSphere never emails a password.

### 4. Demonstrate employee self-service

Sign in as `olivia@northstar.local` and show:

- live personal metrics;
- attendance check-in or history;
- leave balance and request submission;
- profile, documents and approved pay information.

### 5. Complete an HR decision

Return to the HR account. Open **Attendance & Leave**, review the pending request, and approve or reject it with a decision note. Show the resulting notification and audit entry.

### 6. Show the governed workforce decision chain

From Northstar Workforce Intelligence, explain the resolved Engineering hiring-gap evidence. Follow the persisted records through **Engineering workforce expansion**, **Approved engineering expansion plan**, the fulfilled Recruitment Demand, the closed demand-linked Job Opening, and Sophia Chen's hired application. Return to Workforce history to show the recruitment-conversion start fact and effective workforce increase.

### 7. Show leadership scope

Sign in as `aaron@northstar.local`. Show the department-scoped dashboard, workforce summary and decision views. Then sign in as `elena@northstar.local` to contrast organization-wide Executive scope. Explain that candidate PII, protected HR operations and other-company records are denied by the API.

### 8. Prove company isolation

Sign in to Harborline as `priya.nair@harborline.local` or `nadia.rahman@harborline.local`. Show the Logistics Operations structure and its deliberately different attendance, leave, performance, learning and engagement conditions. Confirm that Northstar people and decisions are absent.

### 9. Close with engineering evidence

Mention the Next.js web application, NestJS API, PostgreSQL, Redis worker, Mailpit email capture, Prisma migrations, Docker packaging, automated tests and role-acceptance checks.

## If Docker is unavailable

Do not reset or delete project data. Show the prepared screenshots and documentation pack, then run these code-quality checks:

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Explain that Docker Desktop requires its Windows service and Linux engine to be running; this is an environment issue rather than an application compilation failure.

## Final presentation checklist

- Docker Desktop says **Engine running**.
- `pnpm demo:verify` passes.
- Browser zoom is 100 percent.
- No real employee data or personal email address is displayed.
- Northstar Labs is used for the connected golden-chain demonstration.
- Harborline Logistics is used for tenant-isolation and contrasting-workforce evidence.
- Mailpit contains a fresh activation email.
- Employee, HR and Executive sessions have been tested.
- Backup screenshots are available.
- Unfinished modules are described as roadmap items, not completed production features.
