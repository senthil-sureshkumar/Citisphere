# CitiSphere User Manual

This manual explains how to use the current CitiSphere application as an Employee, HR Manager, Executive, Department Head, or CitiSphere platform administrator.

## 1. Open CitiSphere

For local use, open <http://localhost:3000>. The homepage provides three starting points:

- **Launch Demo** opens the fictional Northstar Labs workspace.
- **Log in** opens the company-aware customer login.
- **Pricing** explains the available product plans. Payment collection is not enabled in this version.

The local API documentation is available at <http://localhost:4000/api/docs>. Development emails appear at <http://localhost:8025>.

## 2. Sign in

### Company user

1. Select **Log in**.
2. Enter the company code supplied by your administrator.
3. Enter your work email and password.
4. Select **Log in securely**.
5. If email verification is enabled, open the sign-in email and enter the supplied code.
6. If the account has more than one assignment, choose the workspace appropriate to the task.

Use **Forgot password** to request a single-use reset link. The response does not reveal whether an account exists. After a successful password reset, existing sessions are revoked.

### First-time activation

1. Open the invitation email sent by CitiSphere.
2. Select the activation link before it expires.
3. Create a password that satisfies the displayed requirements.
4. Complete activation and return to the login page.

Invitation links are single-use. If a link is expired or revoked, ask an HR Manager to resend it.

### Local demonstration accounts

Use company code `northstar-labs` and the local-only password `CitiSphere2026!`.

| Experience                  | Account                  |
| --------------------------- | ------------------------ |
| Employee                    | `olivia@northstar.local` |
| HR Manager                  | `maya@northstar.local`   |
| Department Head / Executive | `aaron@northstar.local`  |

These accounts contain fictional data and must never be copied to production.

## 3. Understand roles and scope

CitiSphere checks both the user’s role and assigned data scope.

- **Employee · Self**: personal employment and self-service records only.
- **HR Manager · Organization**: company-wide People Operations records and workflows.
- **Executive · Organization**: aggregated and governed organization insight.
- **Department Head · Department**: leadership data limited to the assigned department.

HR Managers and executives are also employees. Use the **Workspace** switcher in the sidebar to move between **My Space** and the role-specific workspace. An unavailable route shows **Access restricted** and does not reveal its records.

## 4. Common workspace controls

- Use the sidebar to open permitted modules.
- Use the search button or press `/` to find permitted pages and records.
- Use **Refresh** to reload the current dashboard data.
- Select the bell to open persistent workflow notifications.
- Select **Mark all as read** to update notification status in the database.
- Use the profile action at the bottom of the sidebar to sign out.
- On mobile or narrow windows, use the menu button to open and close navigation.

Success, empty, loading and error messages appear inside the current module. Never refresh repeatedly while a save button is processing.

## 5. Employee workspace

### Home

Review personal status, leave, goals, pay readiness, priority tasks and shortcuts. Dashboard figures use the signed-in employee’s records.

### My Profile

Review verified employment facts such as employee number, work email, job title, department, team, location, manager and joining date. Update private contact, address and emergency-contact information, then select **Save my details**.

### Security

Change the account password, review signed-in devices, revoke other sessions, and manage email sign-in verification where enabled. Password changes disconnect other sessions.

### Attendance

Select **Check in** at the beginning of the workday and **Check out** when finished. Review today’s status and attendance history. HR controls company policies and holidays.

### Leave

1. Review available policy balances.
2. Choose the leave policy and dates.
3. Enter a clear reason and submit.
4. Track the request status in the request list.
5. Cancel a pending request when necessary.

Approval or rejection updates the request and balance, records an audit event, and generates a notification.

### Goals and Performance

Create or review assigned goals, update progress, attach a meaningful progress note, and follow review-cycle status. Review information is limited to the employee and authorized reviewers.

### Learning

Browse available courses, enroll where permitted, continue active learning and update completion progress.

### Pay & Benefits

Review private payslip information and available benefit plans. Enroll in an active plan where enrollment is allowed. Individual pay records are not shown in executive aggregate views.

### Documents

Upload supported employee documents, review stored metadata and download permitted files. Production storage can use encrypted S3-compatible storage; local development uses the Docker document volume.

### Policies

Open published policy versions, read the full content and acknowledge policies that require confirmation.

### Requests

Create a People Operations request with a category, priority, subject and explanation. Track HR progress, read resolution notes and confirm closure after the request is resolved.

## 6. HR Manager workspace

### Overview

Review organization metrics, priority approvals, employee-lifecycle activity and governed workforce signals. Select a card to open the relevant operational module.

### People directory

Use search with department, team and status filters. Sort by name or joining date and use pagination for larger organizations. Select an employee to review the complete record.

Authorized HR Managers can:

- create and invite an employee;
- update job title, status, department, team, location and manager;
- enter an effective date and business reason;
- update private contact details when operationally required; and
- review immutable employment-change history.

Every employment change must include an accurate reason and effective date.

### Organization Structure

Create and maintain departments, teams and work locations. Rename or activate records when needed. Deletion is allowed only when the record is not referenced by employees or another active record.

### Recruitment

Create approved job openings, add applicants and move them through the hiring stages. At the offer stage, use the hire action to create the employee, activation invitation, initial leave balances and onboarding plan in one transaction.

### Onboarding and Offboarding

Create reusable task templates, generate a plan for an employee, assign task owners and due dates, and update task status. Use onboarding for joining activities and offboarding for exits, knowledge transfer, access removal and asset return.

### Attendance & Leave

Review the scoped attendance register, leave queue, company holidays and leave policies. Approve or reject pending requests with an appropriate decision note.

### Company Access

Use **People → Add Employee** for the normal employment-first path. It creates the Employee record, invited account, `EMPLOYEE / SELF` access, activation invitation, and email delivery record in one transaction. Use **Company Access** to review invitation/account state and to grant explicit leadership authority after the employment identity exists.

To create an access-led invitation directly from Company Access when that workflow is appropriate:

1. Enter identity, employee number, job title and department.
2. Choose Employee, HR Manager or Executive. Normal People and bulk onboarding should use Employee.
3. Choose the permitted scope. Employee scope remains Self, HR scope remains Organization, and executives may receive Department or Organization scope.
4. Select **Create invitation & send email**.
5. Confirm delivery in **Invitation activity** or the local Mailpit inbox.

For approved bulk onboarding:

1. Open **Company Access** and select **Download template**.
2. Enter one employee per row. Keep the header names unchanged.
3. Use the short department code from **Organization → Departments** (for example `ENG`), not a database ID.
4. Use the current columns: `email`, `firstName`, `lastName`, `employeeNumber`, `jobTitle`, `departmentCode`, `teamCode`, `managerEmail`, and `joiningDate`.
5. A `managerEmail` must identify an employee who already exists in the company; a manager created later in the same file is not resolved during preview.
6. Select the completed `.csv` file and choose **Preview and check file**.
7. Review the total, ready, warning, and error counts. The preview flags invalid fields and dates, unknown or mismatched department/team codes, missing managers, existing company accounts, and duplicate email addresses or employee numbers within the file.
8. Correct the source file and preview it again until the rows are ready, then select **Import employees and send invitations**.

Only valid rows are imported, and each valid row is provisioned independently. Every imported person receives `EMPLOYEE / SELF` access and an independent, expiring activation email. Assign HR, Organization Executive, or Department Executive authority separately through Company Access. Pending invitations can be resent or revoked from **Invitation activity**.

### Scenario and Workforce Planning demo

Use the Northstar planning records to explain the governed handoff:

1. Open **Workforce Intelligence** and identify the authorized workforce baseline and an explainable condition.
2. Open **Planning → Scenarios**. A Scenario answers “What if?” by displaying the recorded baseline, hypothetical target and signed gap. It does not change any Employee record. Saved versions remain in the register; use **Create next version** only when demonstrating assumption history.
3. Select **Create workforce plan** from the reviewed Scenario. A Workforce Plan answers “What are we formally committing to?” and persists the baseline, target, signed gap, period, owner, scope and linked Scenario version.
4. HR may edit a draft and select **Submit for approval**. HR cannot approve or reject the submitted plan.
5. Sign in as the permitted Department or Organization Executive, open **Workforce Plans**, select the submitted plan and record an approval or rejection reason.
6. An approved positive-gap plan becomes eligible for one Recruitment Demand. HR explicitly creates the demand and later confirms the separate Job Opening handoff; CitiSphere never creates a job or hiring decision automatically.

For the clearest explanation, use a simple example such as baseline `5`, target `6`, signed gap `+1`: the Scenario is a hypothetical option, the Plan is the governed proposal, and Executive approval makes the positive gap eligible for recruitment action.

### Payroll & Compensation

Prepare payroll runs, review employee items and exceptions, then route a completed run for executive approval. Preparation and approval are intentionally separated.

1. Select the employee and payroll period.
2. Enter basic pay, HRA, special allowance, bonus, loss of pay, professional tax and TDS. The system calculates the default provident-fund contribution and applies the employee ESIC contribution when the entered gross pay is within the configured statutory threshold.
3. Review the gross pay, itemized deductions and calculated net pay before creating the draft.
4. Validate the draft and mark it ready only after exceptions have been resolved.
5. An authorized executive approves the ready run. HR can then record payment.

Employees see only their approved statements. They can review the itemized breakdown and download their statement. Statutory calculations in this build are configurable workflow aids; the payroll owner must validate current Indian law, state-specific professional tax and company policy before payment or filing.

### Statutory and bank details

Open an employee in **My People** and use **India employment and payroll identity** to maintain employment type, probation end date, PAN, UAN, ESIC number, tax regime, bank-account last four digits and IFSC. Only HR can change these fields. Employees see masked values in **My Profile**, and executives do not receive the identifiers. Every HR update creates employee-change history and an audit event.

### Indian establishment details

Open **Company Settings** to maintain the legal company name, registered state, CIN, company PAN, TAN, EPFO establishment code and ESIC employer code. These identifiers are masked outside authorized People Operations access.

### Performance and Learning

Create goals, review cycles and courses; assign participants; monitor progress; and close completed activities.

### Engagement and Workload

Create engagement pulses and open them for responses. Results remain protected until the minimum anonymity threshold is reached. Use workload indicators as conversation prompts, not automated employment decisions.

### Employee Relations and Policies

Use Requests or Employee Relations to manage service cases with status and resolution notes. Create controlled policy versions, publish them and monitor acknowledgements.

### HR Operations

Review production email delivery counts and recent deliveries. Failed outbox messages can be safely requeued after the underlying SMTP issue is fixed.

### Reports and Audit Logs

Review scope-aware workforce measures and export the permitted CSV report. Audit entries show the action, resource and timestamp for governed changes.

### Settings

Maintain organization name, locale, timezone, currency and brand color. Confirm changes before leaving the page.

## 7. Executive workspace

Use **My Space** for the same private employee tools available to every employee. Use **Organization** or **My Department** for leadership information.

### Organization executive

Review workforce composition, talent, performance, experience, workload, compensation, hiring, scenario planning, risk and reports at organization scope. Exported reports contain only permitted aggregate information.

### Department Head

The same leadership modules are restricted to the assigned department. People lists, metrics, goals, leave and activity must not include other departments.

Executives approve eligible payroll runs but do not prepare them. Sensitive employee contact, document and individual wellbeing information remains restricted.

## 8. Platform administration

Platform administration is separate from company HR administration. Only CitiSphere operators should receive these credentials.

1. Open the platform-administration entry from the login page.
2. Enter `PLATFORM_ADMIN_EMAIL` and the configured platform password.
3. Create a customer workspace with a unique company name and code.
4. Select a subscription plan and nominate the first workspace owner.
5. Confirm the company appears in the tenant directory.
6. Suspend or reactivate a tenant when authorized.
7. Delete a tenant only when the organization and its data are intentionally being removed and the applicable retention process has been completed.

Platform secrets must contain production-strength random values and must never be entered into the customer-facing application or committed to Git.

## 9. Email delivery

Local development routes messages to Mailpit. Production requires a transactional SMTP provider and verified sender domain.

Email-supported workflows include invitations, password resets, sign-in codes and security notices. In local development, the standalone worker claims messages from the durable PostgreSQL outbox and delivers them to Mailpit. The documented free-production topology instead uses the API's embedded outbox poller. Both modes retry temporary failures with backoff and record final delivery status.

If an expected local email is missing:

1. Confirm the worker is running with `docker compose ps`.
2. Open <http://localhost:8025>.
3. Review **HR Operations** for pending or failed delivery.
4. Inspect `docker compose logs worker --tail 150`.

## 10. Troubleshooting

### The website does not open

Run `docker compose ps`. The web and API services should be healthy. If Docker Desktop was stopped, start it and run `docker compose up --build -d` from the project directory.

### Login fails

Confirm the company code, email and password. A production account may require activation, a password reset or email verification. Local demonstration accounts require the fictional credentials listed above.

### A page says access is restricted

The current role or scope does not permit the route. Return to the dashboard or ask the company administrator to review the user’s role assignment. Do not share another person’s account.

### A save fails

Read the inline error, correct the highlighted data and submit once more. If it continues, capture the page name, approximate time and request ID from the response or logs for the support team.

### Local data needs to be reset

Re-running the seed is intended only for the fictional local environment. Never run the development seed in production. Do not use `docker compose down -v` unless all local database and document data may be erased.

## 11. Safe-use rules

- Use individual accounts; never share passwords.
- Grant the smallest role and scope needed for the person’s work.
- Do not place confidential employee information in free-text fields unless the workflow requires it.
- Verify recipients before sending invitations or exports.
- Treat engagement and workload measures as decision support, not automatic performance judgments.
- Sign out on shared devices and revoke unfamiliar sessions.
- Follow organizational privacy, retention and deletion policies.

## 12. Local operator quick reference

From PowerShell:

```powershell
cd "D:\Projects\Citisphere"
docker compose up --build -d
docker compose ps
```

Verification:

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm uat
```

Stop the stack while preserving data:

```powershell
docker compose down
```

For architecture, deployment boundaries and the recommended demonstration sequence, read `PROJECT_OVERVIEW.md`. For human acceptance sign-off, use `docs/quality/UAT.md`.
