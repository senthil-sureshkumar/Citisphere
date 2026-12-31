# CitiSphere incident response runbook

## Severity

- **SEV-1:** suspected cross-tenant exposure, credential compromise, destructive corruption, public document access or broad outage.
- **SEV-2:** wrong-role access, material workflow corruption, sustained email/queue failure or limited sensitive-data exposure.
- **SEV-3:** contained reliability/security defect with a safe workaround and no known sensitive-data exposure.

## First response

1. Name the incident commander and record UTC start time, affected release and environment.
2. Preserve logs, audit records, deployment history and provider evidence. Do not delete or “clean up” evidence.
3. Contain impact: suspend affected tenants, revoke sessions, disable vulnerable routes or roll back the release.
4. Rotate exposed credentials and signing secrets through the deployment secret manager.
5. Determine affected tenants, people, fields, time range and whether records were read, changed, deleted or exported.
6. Engage the privacy/legal owner to determine contractual or legal notification duties.
7. Restore only from a verified backup and validate tenant counts, sample records, documents and audit continuity.
8. Publish an internal timeline, root cause, corrective actions, owners and deadlines.

## Evidence to record

Request IDs, actor/session IDs, tenant IDs, audit event IDs, sanitized log query links, container/image digest, database migration, object-store events, email provider events, decisions, notifications and recovery validation. Never copy passwords, session tokens, reset links, document content or unnecessary employee data into the incident document.

## Exercise

Before launch, run a tabletop scenario for a leaked HR session and a separate failed database restoration. Record detection time, containment time, recovery time, decision owners and gaps in `docs/launch-approval.json`.
