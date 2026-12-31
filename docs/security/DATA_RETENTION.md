# Data retention and tenant termination

This baseline must be adjusted by the deploying organization’s privacy and legal owners before real employee data is stored.

| Record                                     |                           Default working retention | Termination handling                                               |
| ------------------------------------------ | --------------------------------------------------: | ------------------------------------------------------------------ |
| Active employee and employment history     |             Employment plus locally approved period | Restrict immediately; export or anonymize after approved hold      |
| Authentication sessions and MFA challenges | Session expiry; expired challenges removed promptly | Revoke immediately                                                 |
| Invitations and password-reset tokens      |     Expiry plus short security investigation period | Invalidate immediately                                             |
| Attendance, leave and payroll inputs       |                         Organization/legal schedule | Export, retain or delete under approved schedule                   |
| Documents                                  |                          Category-specific schedule | Disable access, honor legal holds, then delete object and metadata |
| Audit and security evidence                |                      Approved audit/incident period | Preserve access-controlled evidence; never silently rewrite        |
| Email delivery metadata                    |                          Operational support period | Remove payloads and identifiers when no longer necessary           |

Platform deletion is intentionally recoverable. `DELETE /platform/organizations/:id` now suspends the company, revokes sessions, records the operator and reason, and sets a 30-day `purgeAfter` date. It does not immediately destroy customer records. Reactivating the tenant cancels the pending deletion. Permanent purging must be a separate, reviewed offline operation that verifies exports, legal holds, backups and object-storage cleanup.

Quarterly, the privacy owner must review overdue purge dates, legal holds, failed deletions, backup expiry and access to retained records. Never implement an automatic purge until the organization has approved record-by-record rules and a restoration-safe deletion design.
