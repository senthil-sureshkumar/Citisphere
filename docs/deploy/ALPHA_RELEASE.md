# CitiSphere alpha release gate

Release: `0.2.0-alpha.1`  
Purpose: controlled evaluation by the project team, one HR representative, one employee representative, and one executive representative.  
Production billing: intentionally excluded.

## What alpha means

This build is feature-complete for a controlled people-operations evaluation. It is not a general-availability release. Use fictional or expressly approved test data until the privacy, security, restore, and role sign-offs in this document are complete.

## Automated gate

From the repository root, set the local UAT password and run the complete gate:

```powershell
$env:CITISPHERE_UAT_PASSWORD = 'CitiSphere2026!'
pnpm release:verify
```

The gate installs the locked dependencies, runs lint and strict TypeScript checks, executes automated tests, creates production builds, validates Compose, rebuilds the stack, verifies health, creates a backup, restores that backup into an isolated temporary database, runs load thresholds, and checks guarded routes for all three roles.

## Required human gates

- [ ] HR representative completes the HR scenarios in `docs/quality/UAT.md`.
- [ ] Employee representative completes the employee scenarios.
- [ ] Executive or department-head representative completes the executive scenarios.
- [ ] Keyboard-only and 200% text-zoom checks pass on the supported desktop browser.
- [ ] A project member other than the implementer reviews high-risk permissions and destructive actions.
- [ ] Security scan workflows have no unresolved critical findings.
- [ ] Privacy owner approves the test dataset and retention policy.
- [ ] Staging backup is copied off-site and an isolated restore drill passes.
- [ ] Transactional email domain is verified before inviting external testers.
- [ ] Object storage lifecycle and server-side encryption are enabled.

## Conditional external gates

The repository supplies integration points, configuration validation, tests, and operating procedures. The following cannot be truthfully completed inside source code alone:

- Independent penetration-test sign-off
- Legal/privacy sign-off for the deploying organization and jurisdiction
- Real HR, employee, and executive acceptance signatures
- Production SMTP, DNS, S3, monitoring, and identity-provider ownership
- Enterprise SSO certification with the customer’s identity provider

Record the owner, date, evidence link, finding count, and approval decision for each external gate. Do not promote alpha to beta while a critical finding remains open.

## Release decision

| Gate                           | Owner                       | Evidence                                                                    | Status         | Date       |
| ------------------------------ | --------------------------- | --------------------------------------------------------------------------- | -------------- | ---------- |
| Automated release verification | Engineering                 | Local lint, typecheck, 34 tests, build, restore, load and 19-route role UAT | Passed locally | 2026-09-05 |
| Security review                | Security reviewer           | Scan and threat-model review                                                | Pending        |            |
| Privacy review                 | Privacy owner               | `docs/security/PRIVACY_REVIEW.md`                                           | Pending        |            |
| HR acceptance                  | HR representative           | UAT record                                                                  | Pending        |            |
| Employee acceptance            | Employee representative     | UAT record                                                                  | Pending        |            |
| Executive acceptance           | Executive representative    | UAT record                                                                  | Pending        |            |
| Go/no-go                       | Project guide/product owner | Signed decision                                                             | Pending        |            |
