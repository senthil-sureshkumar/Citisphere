# CitiSphere launch readiness

This gate prevents a technically working build from being presented as safe for real employee information before operational, security, privacy and role acceptance evidence exists.

## Automated gate

Run the normal engineering gate:

```powershell
pnpm release:verify
```

For an actual launch candidate, copy `docs/launch-approval.template.json` to the ignored `docs/launch-approval.json`, fill it with real names, dates and evidence links, then run:

```powershell
pnpm launch:verify
```

The launch command fails when any required approval is absent. Approval files are deliberately ignored because they may contain private internal links.

## Required evidence

- Employee, HR and executive/department-head UAT against the same release commit.
- Product owner confirmation that the release scope and known limitations are accurate.
- Security owner review of secrets, network exposure, access, logging, storage and restore controls.
- Privacy owner approval of lawful basis, notices, retention, subprocessors and employee-rights handling.
- Independent penetration-test report with no unresolved critical/high findings.
- Successful encrypted backup and restore drill with recorded recovery time and data-loss window.
- Incident-response tabletop exercise with named technical, product, privacy and communications owners.

## Blocking conditions

Do not launch with real employee data when any of the following exists: cross-tenant access, wrong-role access, data corruption, sample-data fallback in authenticated workspaces, unencrypted public storage, production seed data, exposed credentials, missing restoration evidence, unresolved critical/high security findings, or unsigned privacy/UAT records.

## Deployment decision

The approver records the exact Git commit, container image digests, database migration, environment, rollback owner and monitoring dashboard. A later code or configuration change invalidates the approval and requires the automated gate again.
