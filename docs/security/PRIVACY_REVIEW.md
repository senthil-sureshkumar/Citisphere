# CitiSphere alpha privacy review

This is an engineering checklist, not legal advice. The deploying organization must assign a privacy owner and confirm applicable employment and privacy law.

## Data inventory

| Category                    | Purpose                                                | Typical access                         | Alpha storage                       |
| --------------------------- | ------------------------------------------------------ | -------------------------------------- | ----------------------------------- |
| Identity and contact        | Employment administration and communication            | Employee and authorized HR             | PostgreSQL                          |
| Employment and organization | Position, reporting and lifecycle workflows            | Employee, scoped leaders and HR        | PostgreSQL                          |
| Attendance and leave        | Time administration and entitlements                   | Employee, scoped leaders and HR        | PostgreSQL                          |
| Compensation and benefits   | Payroll preparation and employee self-service          | Employee, HR and authorized executives | PostgreSQL                          |
| Documents                   | Contracts, identity and employment evidence            | Employee and explicitly authorized HR  | S3-compatible storage plus metadata |
| Engagement responses        | Anonymous organizational signals                       | Aggregated HR/executive access         | Pseudonymized PostgreSQL records    |
| Security and audit          | Fraud prevention, accountability and incident response | Restricted operators/HR                | PostgreSQL and protected logs       |

## Required decisions before real data

- Document the lawful basis and employee notice for every category.
- Minimize fields and disable modules the organization cannot justify.
- Define retention by record type, including deletion/hold exceptions.
- Define access-review frequency and joiner/mover/leaver ownership.
- Record data locations, subprocessors and cross-border transfer controls.
- Establish employee access/correction/deletion request procedures.
- Establish breach triage, notification ownership and evidence retention.
- Confirm backup expiry matches the approved retention policy.
- Confirm engagement anonymity thresholds are appropriate for small teams.

## Alpha restrictions

- Use fictional data unless every tester and privacy owner approves the dataset.
- Do not upload government identifiers, medical records or real payroll documents.
- Do not use workforce insights for automated employment decisions.
- Do not invite external users until SMTP domain ownership and access support are ready.

## Sign-off record

| Decision                    | Owner | Outcome/evidence | Date |
| --------------------------- | ----- | ---------------- | ---- |
| Data inventory approved     |       | Pending          |      |
| Retention schedule approved |       | Pending          |      |
| Test dataset approved       |       | Pending          |      |
| Subprocessors reviewed      |       | Pending          |      |
| Employee notice reviewed    |       | Pending          |      |
| Incident process tested     |       | Pending          |      |
