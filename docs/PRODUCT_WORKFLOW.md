# CitiSphere Product Workflow

CitiSphere combines tenant HR Management, effective-dated Workforce Intelligence, and human Executive Decision Support. This is the current operating model, not a billing or autonomous-decision roadmap.

## Customer and account lifecycle

| Step                                   | Status      | Current behavior                                                                                                                                                                                                                                                                                              |
| -------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Visitor                             | IMPLEMENTED | The public site explains the product and its role-aware operating model.                                                                                                                                                                                                                                      |
| 2. Pricing/package selection           | IMPLEMENTED | Team, Starter, Professional, and Enterprise are product-packaging choices with stated seat limits. Prices are informational; no payment is processed.                                                                                                                                                         |
| 3. Controlled access request           | IMPLEMENTED | A selected package opens a prefilled access request. The site explicitly says no payment is taken and that CitiSphere administration provisions approved evaluation workspaces.                                                                                                                               |
| 4. Platform tenant provisioning        | IMPLEMENTED | A separately authenticated Platform Admin creates an organization, core departments, trial subscription/plan, and first administrator identity in one transaction.                                                                                                                                            |
| 5. Initial HR administrator invitation | IMPLEMENTED | Provisioning creates a PREBOARDING Employee, INVITED User, EMPLOYEE + SELF personal access, HR + ORGANIZATION authority, single-use invitation, and activation outbox message.                                                                                                                                |
| 6. Account activation                  | IMPLEMENTED | A valid unexpired pending invitation sets the password, activates the user, verifies email, consumes the invitation, and audits activation. The linked employee becomes active when its employment start is effective; a future starter remains preboarding until lifecycle completion on or after that date. |
| 7. Organization setup                  | IMPLEMENTED | A lightweight HR Overview checklist links the first administrator to organization settings, departments, teams, People, leadership authority, and Company Access. The existing governed pages remain the system of record; no parallel wizard is used.                                                        |
| 8. Employee creation/invitation        | IMPLEMENTED | Add Employee and CSV import create Employee + INVITED User + EMPLOYEE/SELF access + invitation + outbox message. People owns employment fields, while Company Access explicitly grants HR or Executive authority. Persisted plan seat limits are enforced server-side.                                        |

## Organization and access onboarding chain

```text
Request Access
  -> separate Platform Operations review
  -> transactional tenant + plan + first HR provisioning
  -> single-use invitation activation
  -> HR Overview setup checklist
  -> organization profile -> departments -> teams
  -> People: employee record + standard Employee/Self account
  -> optional CSV preview and valid-row import
  -> Company Access: explicit HR / CEO / HOD authority
  -> invitation delivery and first login
  -> server-selected My, HR, or Executive workspace from stored assignments
```

### Demo account model

For each demo company, provision accounts without hardcoded source passwords:

1. **First HR:** Platform Operations creates the tenant and first invited HR. The user activates through the emailed single-use invitation.
2. **Three Employees:** HR uses People or the CSV preview/import flow. Both create `EMPLOYEE + SELF` access and invitations.
3. **Department Executive / HOD:** HR creates the employment identity as an Employee, then uses Company Access to assign `EXECUTIVE + DEPARTMENT + departmentId`. Existing sessions are revoked after assignment.
4. **Organization Executive / CEO:** HR creates the employment identity as an Employee, then uses Company Access to assign `EXECUTIVE + ORGANIZATION`.
5. **Additional HR:** HR creates the employment identity as an Employee, then uses Company Access to assign `HR + ORGANIZATION`.
6. **Platform Admin:** remains a separate CitiSphere operator credential and is never created as a tenant employee through these steps.

The same email may exist in different organizations because tenant login includes the organization code. Employee numbers, department/team references, invitations, role assignments, and sessions remain organization-bound.

Public self-service tenant creation, checkout, card processing, invoices, recurring billing, and automatic subscription activation are **OUT OF SCOPE**. Platform Admin remains the provisioning authority.

## Daily product operation

| Step                              | Status      | Current behavior                                                                                                                                                                                                                |
| --------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 9. Employee daily workflows       | IMPLEMENTED | SELF-scoped profile, attendance, leave, goals/reviews, learning, payroll/documents, requests, notifications, activity, and protected engagement flows.                                                                          |
| 10. HR workflows                  | IMPLEMENTED | Organization-scoped People, recruitment, lifecycle, performance, learning, engagement, payroll/documents, service operations, policies, access, audit, intelligence, and planning.                                              |
| 11. Executive scope               | IMPLEMENTED | Organization Executive receives organization strategic data; Department Executive receives server-enforced assigned-department data. Operational candidate PII and tenant administration remain unavailable.                    |
| 12. Workforce Intelligence        | IMPLEMENTED | Current operational records and effective-dated workforce facts drive scoped headcount, movement, joins/exits, attendance, leave, engagement, and review metrics.                                                               |
| 13. Explainable Insights          | IMPLEMENTED | Deterministic persisted rules store evidence, period, severity, scope, status, and fingerprints. No black-box employment score is used.                                                                                         |
| 14. Scenario Planning             | IMPLEMENTED | Versioned hypothetical assumptions compare a recorded baseline with a scenario without changing employee records.                                                                                                               |
| 15. Workforce Planning            | IMPLEMENTED | A governed plan persists baseline, target, signed gap, period, owner, source scenario, scope, state, and decision history.                                                                                                      |
| 16. Executive approval            | IMPLEMENTED | Authorized Executives approve or reject submitted plans within server-enforced organization or department scope. HR creates and submits plans but cannot bypass Executive governance.                                           |
| 17. Recruitment Demand            | IMPLEMENTED | Only an approved positive-gap plan can create one traced demand. Executive access is read-only.                                                                                                                                 |
| 18. Job Opening                   | IMPLEMENTED | HR explicitly confirms the handoff; one demand creates at most one linked opening. No opening is created automatically.                                                                                                         |
| 19. Recruitment                   | IMPLEMENTED | HR manages candidates, applications, controlled stage transitions, offer/hire/reject, and opening capacity. Candidate PII stays HR-only.                                                                                        |
| 20. Candidate conversion          | IMPLEMENTED | A human-confirmed offer conversion transaction creates Employee + INVITED User + EMPLOYEE/SELF role + invitation + onboarding artifacts, while enforcing opening and plan capacity.                                             |
| 21. Employee onboarding           | IMPLEMENTED | Lifecycle plans/templates/tasks track progress. Invitation activation establishes active access; onboarding tasks remain auditable operational work.                                                                            |
| 22. Offboarding/access revocation | IMPLEMENTED | The final task cannot complete before the organization-local target date. Completion atomically preserves history, marks employment offboarded, suspends the user, revokes sessions, records an exit fact, and audits shutdown. |

## Golden governed decision chain

```text
Operational HR data
  -> EmployeeWorkforceFact history
  -> scoped Workforce Intelligence
  -> persisted explainable WorkforceInsight
  -> hypothetical versioned WorkforceScenario
  -> governed WorkforcePlan
  -> human approval/rejection
  -> approved positive-gap RecruitmentDemand
  -> explicit HR JobOpening handoff
  -> Candidate + JobApplication
  -> human Offer/Hire decision
  -> Employee + invited account + onboarding
  -> opening CLOSED and demand FULFILLED at capacity
```

Every persisted stage is tenant-bound. Department Executive records remain department-bound. Scenario calculations never mutate employee records, and CitiSphere does not automatically hire, terminate, rank, or make consequential employment decisions.

## Security challenge versus invitation

- **Invitation** is the single-use initial account-activation credential. It binds email, organization, role, and scope and is consumed when the user chooses a password.
- **OTP** is a purpose-bound verification challenge for `LOGIN_VERIFICATION`, `EMAIL_VERIFICATION`, or `PASSWORD_RESET`. Codes are hashed, expire, have attempt limits and resend cooldowns, and cannot substitute for an invitation or reset authorization.
- Both use the durable `EmailOutbox` delivery infrastructure. Administrative delivery views expose safe metadata, not raw OTPs, reset secrets, or activation tokens.

## Commercial status

- Product packaging and persisted trial/subscription records: **IMPLEMENTED**.
- Controlled evaluation request and Platform Admin provisioning: **IMPLEMENTED**.
- Live billing provider, checkout, payments, invoices, and recurring subscription automation: **OUT OF SCOPE**.
- Broad feature-entitlement gating by plan: **OUT OF SCOPE**; the current implementation enforces the existing employee limit only.
