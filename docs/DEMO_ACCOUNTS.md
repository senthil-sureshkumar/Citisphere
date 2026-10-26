# CitiSphere fictional demo accounts

These identities exist only in the local development seed. They are not production credentials. Use the local seed password configured by the repository's development workflow; do not copy that convention into a deployed environment.

## Northstar Labs (`northstar-labs`)

| Persona                             | Email                    | Role and scope                                               | Demonstration purpose                                                                      |
| ----------------------------------- | ------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Organization HR                     | `maya@northstar.local`   | `HR / ORGANIZATION` and `EMPLOYEE / SELF`                    | People operations, planning, recruitment, administration, and personal workspace isolation |
| Department Executive / HOD          | `aaron@northstar.local`  | `EXECUTIVE / DEPARTMENT (Engineering)` and `EMPLOYEE / SELF` | Engineering-only executive decisions and personal workspace isolation                      |
| Organization Executive / CEO        | `elena@northstar.local`  | `EXECUTIVE / ORGANIZATION` and `EMPLOYEE / SELF`             | Organization-wide decision support and workforce-plan approval                             |
| Employee — established              | `olivia@northstar.local` | `EMPLOYEE / SELF`                                            | Personal attendance, leave, goals, learning, payroll, documents, and requests              |
| Employee — strong progression       | `noah@northstar.local`   | `EMPLOYEE / SELF`                                            | Strong attendance and progressing performance evidence                                     |
| Employee — recent golden-chain hire | `sophia@northstar.local` | `EMPLOYEE / SELF`                                            | Recruitment-to-workforce feedback and shorter historical coverage                          |

Northstar contains additional fictional employees so the workforce charts, privacy thresholds, team distributions, and HR registers are meaningful.

## Harborline Logistics (`harborline-logistics`)

| Persona                      | Email                           | Role and scope                                                        | Demonstration purpose                                                                    |
| ---------------------------- | ------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Organization HR              | `priya.nair@harborline.local`   | `HR / ORGANIZATION` and `EMPLOYEE / SELF`                             | Independent tenant operations and personal workspace isolation                           |
| Department Executive / HOD   | `marcus.reed@harborline.local`  | `EXECUTIVE / DEPARTMENT (Logistics Operations)` and `EMPLOYEE / SELF` | Department-scoped analytics and direct-scope isolation                                   |
| Organization Executive / CEO | `nadia.rahman@harborline.local` | `EXECUTIVE / ORGANIZATION` and `EMPLOYEE / SELF`                      | Organization-wide Harborline workforce view                                              |
| Employee — strong performer  | `aisha.khan@harborline.local`   | `EMPLOYEE / SELF`                                                     | Completed goal, learning, and review with strong attendance                              |
| Employee — attention case    | `vikram.rao@harborline.local`   | `EMPLOYEE / SELF`                                                     | Approved leave, an at-risk goal, incomplete learning, and a recorded team movement       |
| Employee — recent joiner     | `meera.iyer@harborline.local`   | `EMPLOYEE / SELF`                                                     | Short attendance history, pending leave, onboarding-oriented goal, and limited analytics |

Harborline contains additional fictional operations employees to produce a workforce profile that is distinct from Northstar rather than an identical clone.

## Platform operations

Platform Operations uses the separate environment-configured platform administrator identity. It is not a tenant user and does not receive HR access to either company. The platform directory can demonstrate safe tenant metadata for Northstar Labs, Harborline Logistics, and the lightweight Lumina Health Systems workspace template.

## Safety notes

- All names, emails, and records are fictional.
- Never place production passwords, invitation tokens, OTPs, or platform secrets in this file.
- Role selection is not performed at login; the server derives workspaces from persisted role assignments.
- Northstar and Harborline identities are organization-bound and must never be interchangeable.
