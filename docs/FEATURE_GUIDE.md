# CitiSphere feature guide

CitiSphere is a multi-company people operations platform. Access is determined by company, role, relationship and assigned scope. The same employee can use personal self-service while also receiving HR, manager or executive responsibilities.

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

The API writes email jobs to a durable outbox. The worker delivers invitation, password-reset, verification and security messages through SMTP, retries transient failures with backoff and recovers interrupted work. Local development uses Mailpit so messages never leave the computer.

## Documents and storage

Local development stores document bytes in the managed Docker volume. Staging and production use an S3-compatible private bucket with server-side encryption and time-limited downloads. PostgreSQL and document storage must be backed up as one recovery set.

## Current alpha boundaries

The alpha is intended for controlled evaluation with fictional or approved test data. Pricing and payment processing are presentation-only and do not charge or store card information. General availability still requires completed human UAT, production provider configuration, privacy approval and independent security review.
