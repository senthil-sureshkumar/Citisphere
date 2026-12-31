# CitiSphere fictional demo accounts

These identities exist only in the local development seed. They are not production credentials. Use the local seed password configured by the repository's development workflow; do not copy that convention into a deployed environment.

## Northstar Labs (`northstar-labs`)

| Persona                             | Email                    | Role and scope                                               | State  | Demonstration purpose                                                                      |
| ----------------------------------- | ------------------------ | ------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------ |
| Organization HR                     | `maya@northstar.local`   | `HR / ORGANIZATION` and `EMPLOYEE / SELF`                    | ACTIVE | People operations, planning, recruitment, administration, and personal workspace isolation |
| Department Executive / HOD          | `aaron@northstar.local`  | `EXECUTIVE / DEPARTMENT (Engineering)` and `EMPLOYEE / SELF` | ACTIVE | Engineering-only executive decisions and personal workspace isolation                      |
| Organization Executive / CEO        | `elena@northstar.local`  | `EXECUTIVE / ORGANIZATION` and `EMPLOYEE / SELF`             | ACTIVE | Organization-wide decision support and workforce-plan approval                             |
| Employee — established              | `olivia@northstar.local` | `EMPLOYEE / SELF`                                            | ACTIVE | Personal attendance, leave, goals, learning, payroll, documents, and requests              |
| Employee — strong progression       | `noah@northstar.local`   | `EMPLOYEE / SELF`                                            | ACTIVE | Strong attendance and progressing performance evidence                                     |
| Employee — recent golden-chain hire | `sophia@northstar.local` | `EMPLOYEE / SELF`                                            | ACTIVE | Recruitment-to-workforce feedback and shorter historical coverage                          |

Northstar contains additional fictional employees so the workforce charts, privacy thresholds, team distributions, and HR registers are meaningful.

## Harborline Logistics (`harborline-logistics`)

| Persona                      | Email                           | Role and scope                                                        | State  | Demonstration purpose                                                                    |
| ---------------------------- | ------------------------------- | --------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------- |
| Organization HR              | `priya.nair@harborline.local`   | `HR / ORGANIZATION` and `EMPLOYEE / SELF`                             | ACTIVE | Independent tenant operations and personal workspace isolation                           |
| Department Executive / HOD   | `marcus.reed@harborline.local`  | `EXECUTIVE / DEPARTMENT (Logistics Operations)` and `EMPLOYEE / SELF` | ACTIVE | Department-scoped analytics and direct-scope isolation                                   |
| Organization Executive / CEO | `nadia.rahman@harborline.local` | `EXECUTIVE / ORGANIZATION` and `EMPLOYEE / SELF`                      | ACTIVE | Organization-wide Harborline workforce view                                              |
| Employee — strong performer  | `aisha.khan@harborline.local`   | `EMPLOYEE / SELF`                                                     | ACTIVE | Completed goal, learning, and review with strong attendance                              |
| Employee — attention case    | `vikram.rao@harborline.local`   | `EMPLOYEE / SELF`                                                     | ACTIVE | Approved leave, an at-risk goal, incomplete learning, and a recorded team movement       |
| Employee — recent joiner     | `meera.iyer@harborline.local`   | `EMPLOYEE / SELF`                                                     | ACTIVE | Short attendance history, pending leave, onboarding-oriented goal, and limited analytics |

Harborline contains additional fictional operations employees to produce a workforce profile that is distinct from Northstar rather than an identical clone.

## Platform operations

Platform Operations uses the separate environment-configured platform administrator identity. It is not a tenant user and does not receive HR access to either company. The platform directory can demonstrate safe tenant metadata for Northstar Labs, Harborline Logistics, and the lightweight Lumina Health Systems workspace template.

## Current login count

- **Curated tenant demo users:** 12 (six Northstar and six Harborline identities listed above).
- **All login-ready tenant identities in the current local seed:** 54 — Northstar 16, Harborline 19, and the lightweight Lumina workspace 19. The additional identities support workforce charts and records; they are not the recommended presentation personas.
- **Platform operator:** one separate environment-configured identity when `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD` are present.
- **Total recommended presentation identities:** 13 when the local Platform Operations credential is configured.
- **Total technically login-ready local identities:** 55 when the configured Platform Operations identity is included.

The shared local seed password is intentionally a development-only convention documented in `LOCAL_DEVELOPMENT.md`. It is not a production secret and must not be reused outside the local demo environment.

## Creating another login correctly

### Normal employee

1. In **HR Workspace → People**, select **Add Employee**.
2. Enter the employee number, name, work email, job title, department, optional team and manager, and joining date.
3. A successful transaction creates the employment record, an `INVITED` User, `EMPLOYEE / SELF` access, a single-use invitation, an `EmailOutbox` activation message, initial leave balances for active policies, a workforce-start fact, and an audit entry.
4. Open the activation email in local Mailpit at <http://localhost:8025>. The employee chooses a password through the invitation link.
5. If the joining date is effective, activation changes the Employee from `PREBOARDING` to `ACTIVE`. A future starter remains `PREBOARDING` and cannot log in until lifecycle rules make the employment effective.

### HR, CEO, or HOD authority

**People** remains the employment record. **Administration → Company Access** is the access-control surface. Select the existing employee account and assign one of these valid patterns:

- HR: retain `EMPLOYEE / SELF`, add `HR / ORGANIZATION`.
- Organization Executive / CEO: retain `EMPLOYEE / SELF`, add `EXECUTIVE / ORGANIZATION`.
- Department Executive / HOD: retain `EMPLOYEE / SELF`, add `EXECUTIVE / DEPARTMENT` with the permitted department.

The server validates these combinations and revokes existing sessions after an access change. Login never asks the user to choose a role; stored assignments determine the available workspaces.

### Bulk employees

Use **Administration → Company Access → Download template**. The current columns are `email`, `firstName`, `lastName`, `employeeNumber`, `jobTitle`, `departmentCode`, `teamCode`, `managerEmail`, and `joiningDate`. Preview validates each row before confirmation. Valid rows are provisioned independently as `EMPLOYEE / SELF`; elevated authority is assigned later in Company Access. A manager referenced by email must already exist in the company—the preview does not resolve a manager created later in the same file.

### New company and first HR

Public pricing sends a controlled access request; it does not create a tenant or take payment. A CitiSphere operator signs into the separate **Platform Operations** surface and enters the company name, unique company code, product plan, and the initial administrator's first name, last name, work email, and job title. One transaction creates the Organization, People Operations and General departments, trial Subscription, `PREBOARDING` owner Employee, `INVITED` User, `EMPLOYEE / SELF` and `HR / ORGANIZATION` assignments, workforce-start fact, invitation, activation outbox message, and audit entries. The first HR activates through Mailpit locally, then uses Administration to configure the organization, departments, teams, People, and Company Access.

## Safety notes

- All names, emails, and records are fictional.
- Never place production passwords, invitation tokens, OTPs, or platform secrets in this file.
- Role selection is not performed at login; the server derives workspaces from persisted role assignments.
- Northstar and Harborline identities are organization-bound and must never be interchangeable.
