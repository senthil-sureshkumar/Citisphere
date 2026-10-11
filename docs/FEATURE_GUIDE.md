# CitiSphere feature guide

CitiSphere is a multi-company people operations platform. Access is determined by company, role, relationship and assigned scope. The same employee can use personal self-service while also receiving HR, manager or executive responsibilities.

## Product feature architecture

The workspace is arranged by business responsibility so that users can find a workflow without knowing the underlying technical module.

| Product area          | Purpose                           | Main capabilities                                                                                        |
| --------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------- |
| My workspace          | Private employee self-service     | Profile, security, personal attendance, leave, goals, performance, learning, pay, documents and requests |
| People management     | Employee lifecycle administration | Directory, organization structure, recruitment, onboarding, offboarding and company access               |
| Time management       | Working time and availability     | Attendance, leave, holidays, schedules, corrections and workload signals                                 |
| Talent and growth     | Capability and performance        | Goals, reviews, learning, engagement and development                                                     |
| Pay and benefits      | Employee reward                   | Compensation, payroll preparation, payslips and benefit enrollment                                       |
| Workplace operations  | Daily HR service delivery         | Assets, expenses, employee relations and HR requests                                                     |
| Governance            | Controlled company administration | Policies, acknowledgements, audit history, permissions and settings                                      |
| Insights and planning | Workforce decisions               | Operational dashboards, workforce planning, reports, trends and exports                                  |

Employees receive a simplified version of these areas. HR receives the complete operational structure. Executives receive workforce, talent, planning and governance information within their assigned organization or department scope.

## Connected workflow model

The employee lifecycle is one continuous record rather than a collection of unrelated screens.

1. Recruitment creates the approved position, candidate and application history.
2. Candidate conversion creates the employee, account, role, leave balances and onboarding plan.
3. Onboarding coordinates documents, access, tasks and equipment.
4. People management maintains effective-dated employment and organization changes.
5. Attendance and leave supply working-time information to operations and payroll preparation.
6. Goals, reviews, learning and engagement form the employee development record.
7. Compensation, payroll and benefits remain protected by additional role and relationship checks.
8. Offboarding coordinates handover, asset return, access removal and final records.
9. Notifications, email delivery and audit entries support every workflow.

## Analytics model

Analytics must be generated from authorized operational records. Dashboard values must not be maintained as separate manual figures.

1. Source records are filtered by organization, role and assigned scope.
2. Operational metrics show current work such as pending approvals, incomplete onboarding and attendance exceptions.
3. Trend metrics compare headcount, hiring, leave, performance and engagement over time.
4. Decision signals highlight material changes or thresholds that need attention.
5. Reports and exports apply the same access rules as their source screens.

Employee analytics remain personal. Department heads receive department aggregates. HR receives permitted company operations. Executives receive authorized organization or function summaries. Platform operators receive tenant health information rather than unrestricted employee records.

## Delivery priorities

The next development work should deepen existing workflows before introducing additional modules.

1. Ensure every visible dashboard value is calculated from database records.
2. Complete attendance shifts, overtime, regularization and monthly closing.
3. Complete leave accrual, carry-forward and multi-level approval rules.
4. Add recruitment interviews, scorecards, offer approval and offer acceptance.
5. Automate onboarding and offboarding reminders, readiness and exception checks.
6. Add review cycles, calibration, competencies and skills-based learning recommendations.
7. Complete Indian payroll components, statutory deductions, maker-checker approval and payslips.
8. Expand analytics with filters, time-series trends, threshold alerts and scheduled reports.
9. Add workflow tests for success, rejection, cancellation, duplicate submission and cross-company access.
10. Complete staging validation for company creation, employee import, login, email delivery and role permissions.

## Employee workspace

### Profile and employment

Employees can review their personal details, employment information, manager, department, team and location. Private contact and emergency information remains separated from general directory data. Permitted updates are saved to the employee record without exposing another employee’s information.

### Attendance and leave

Employees can check in and out, review recent attendance, see leave balances, submit requests and cancel eligible requests. Working-day calculations exclude weekends and configured company holidays. Notifications show the result of approval and rejection decisions.

### Pay, benefits and documents

Payslips, benefit enrollments and personal documents are restricted to the signed-in employee. Document downloads are authorized before a local file or time-limited object-storage link is returned.

### Growth and support

Employees can follow goals, review cycles, learning enrollments, policies and HR service requests. Policy acknowledgements and request updates remain visible after refresh and re-login.

## HR workspace

### People administration

HR can search the employee directory, maintain employment data and manage departments, teams and locations. Important employment changes require a business reason and create an effective-dated history and audit entry. Records still in use cannot be removed from the organization structure.

### Invitations and account activation

HR can invite one employee or import invitations from CSV. Invitations are single-use, expire automatically and support controlled resend or revocation. Activation creates the user’s password and invalidates the invitation token. Delivery status is available to HR without exposing password or token values.

### Recruitment and hiring

HR can create job openings, register applicants and move applications through the hiring stages. Converting an accepted offer creates the user account, employee record, role assignment, leave balances, onboarding plan and activation email in one transaction.

### Onboarding and offboarding

Reusable templates define tasks, owners and relative due dates. HR can create an employee plan, track progress and record task completion. Offboarding follows the same controlled structure for access removal, handover and exit tasks.

### Time, leave and payroll preparation

HR can review organization attendance, configure leave policies and holidays, decide leave requests and prepare payroll runs. Payroll preparation and executive approval are separate responsibilities, and employee payslips stay private.

### Policies, engagement and service delivery

HR can publish versioned policies, manage employee requests, create engagement pulses and review protected aggregate results. Engagement analytics are withheld until the minimum response threshold is reached. Failed application emails can be reviewed and deliberately retried from email operations.

### Reports and audit

Reports and CSV exports apply the signed-in user’s company and scope. Audit history records sensitive administrative actions, their actor and their outcome.

## Executive workspace

Executives receive workforce summaries, people views and reports appropriate to their assignment.

- CEO, CFO and organization executives can receive organization-level views permitted by their role.
- Function executives receive the relevant organization and function information.
- Department heads remain restricted to employees and results inside their assigned department.
- Payroll approval is available only when a prepared run reaches the required state.
- HR-only administration remains unavailable even when the executive is also an employee.

## Platform administration

CitiSphere operators can create, suspend and manage company workspaces. Company provisioning creates the tenant, subscription record, first administrator and activation invitation together. Platform access is separate from customer employee access and does not silently grant permission to customer records.

## Email delivery

The API writes email jobs to a durable PostgreSQL outbox. Local development uses the standalone worker and Mailpit, so messages never leave the computer. The documented free-production topology uses the API's embedded outbox poller with provider-agnostic SMTP; it preserves retries and interrupted-work recovery without requiring Redis or an always-on worker.

## Documents and storage

Local development stores document bytes in the managed Docker volume. Staging and production use an S3-compatible private bucket with server-side encryption and time-limited downloads. PostgreSQL and document storage must be backed up as one recovery set.

## Current alpha boundaries

The alpha is intended for controlled evaluation with fictional or approved test data. Pricing and payment processing are presentation-only and do not charge or store card information. General availability still requires completed human UAT, production provider configuration, privacy approval and independent security review.
