# CitiSphere threat model

## Protected assets

- Identity, employment, compensation, attendance and leave records
- Authentication cookies, password hashes, MFA challenges and reset/invitation tokens
- Documents and their storage keys
- Tenant configuration, role assignments and audit evidence
- Email delivery metadata and workforce aggregates

## Trust boundaries

1. Browser to web origin over HTTPS
2. Web proxy to API
3. API/worker to PostgreSQL, Redis, SMTP and object storage
4. Platform operator control plane to tenant provisioning
5. Customer administrators to employee-scoped records

## Priority threats and controls

| Threat                             | Delivered control                                                                                                                      | Required operational follow-up                                         |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Cross-tenant data access           | Organization ID is derived from the opaque session and applied in services                                                             | Add adversarial tests to every new query                               |
| Privilege escalation               | Role and scope guards; department-scoped executive context                                                                             | Review each new controller and export                                  |
| Session theft                      | HttpOnly, Secure, high-priority production cookie; hashed opaque token, bounded expiry and remote revocation                           | Require HTTPS and review proxy cookie handling                         |
| CSRF                               | Same-origin validation on state-changing production requests                                                                           | Keep API behind the same web origin                                    |
| Credential attack                  | Argon2 hashes, throttling, lockout and optional email verification                                                                     | Connect alerting to repeated lockouts                                  |
| Token replay                       | Hashed, expiring, single-use invitation/reset/MFA tokens                                                                               | Test clock skew and email-link scanners                                |
| Document disclosure                | Tenant/scope checks, upload size/type/signature validation, protected download headers, short S3 presigning and server-side encryption | Restrict bucket policy, malware-scan uploads and test object lifecycle |
| Anonymous survey re-identification | Pseudonymization and minimum-response threshold                                                                                        | Review small-department reporting combinations                         |
| Payroll fraud                      | HR preparation and executive approval separation with audit events                                                                     | Require two named UAT testers                                          |
| Destructive administrator action   | Explicit controls and safe relationship checks                                                                                         | Add provider snapshots and run restore drills                          |
| Dependency/supply-chain compromise | Frozen lockfile, audit, CodeQL, Trivy, Gitleaks, non-root containers and Dependabot                                                    | Review and pin approved remediation releases                           |
| Information leakage in errors      | Structured generic 500 responses and request IDs                                                                                       | Send logs only to restricted retention-controlled storage              |

## Release rule

Revisit this model when adding SSO, billing, payroll-provider synchronization, mobile clients, automated decision support, or new categories of sensitive data. An external penetration test and organization-specific privacy review remain mandatory before public production.
