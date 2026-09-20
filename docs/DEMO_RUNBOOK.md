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

The local company code is `northstar-labs`. The fictional Employee, HR and Executive accounts are listed in the terminal after verification. Their local-only password is `CitiSphere2026!`.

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

### 6. Show leadership scope

Sign in as `aaron@northstar.local`. Show the department-scoped dashboard, permitted people directory, workforce summary and decision views. Explain that protected HR-only data and other-company records are denied by the API.

### 7. Close with engineering evidence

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
- Northstar Labs is used for the guided demonstration.
- Mailpit contains a fresh activation email.
- Employee, HR and Executive sessions have been tested.
- Backup screenshots are available.
- Unfinished modules are described as roadmap items, not completed production features.
