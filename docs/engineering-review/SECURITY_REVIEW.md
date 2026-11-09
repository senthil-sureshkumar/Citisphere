# Security review

Static review plus API-level tests on 2026-11-06. This is not a penetration test, and passing tests do not prove the absence of vulnerabilities. An independent test is still required before real employee data is stored.

No cross-tenant read or write path was found: every by-id lookup traced was tenant-scoped before use. The serious findings were role and scope over-exposure inside a tenant, plus governance gaps.

## Fixed in this review

Each fix has a regression test unless marked otherwise. "E2E" means real HTTP and PostgreSQL.

| Severity | Finding                                                                                                                         | Fix                                                                                        | Test                                        |
| -------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------- |
| P0       | Next.js versions with critical remote-code-execution advisories; 37 production advisories in all, while docs claimed none       | Upgraded Next to 16.4.5 and nodemailer to 10.3.1; transitive overrides. Audit is now clean | `pnpm audit --prod`                         |
| P0       | An Executive could approve a plan they created, edited or submitted. The old E2E test asserted this as correct                  | Approval refused for anyone who proposed the plan, including dual-role users               | E2E                                         |
| P0       | Organization Executives could read every employee's pay through `/payroll/runs` and `/payroll/runs/:id`                         | Executives get run totals to approve from; individual lines are HR only                    | E2E                                         |
| P0       | Executives could read individual reviews, ratings and goals                                                                     | Individual rows are HR or self                                                             | E2E                                         |
| P1       | Named Executive access to leave reasons, attendance, lifecycle plans (including pending exits), assets, expenses and work items | HR or self only; Executives keep aggregates                                                | E2E                                         |
| P1       | Department Executives could search employees' private document titles                                                           | Document search is HR or self                                                              | E2E                                         |
| P1       | "My Assets" and "My Expenses" showed HR the whole organization, with admin controls                                             | `scope=mine` plus a self-only personal view                                                | E2E (API); UI not browser-tested            |
| P1       | HR could decide or pay their own leave, expenses and review                                                                     | Refused while another active HR exists                                                     | E2E (leave); same helper elsewhere          |
| P1       | Last-HR protection counted never-activated invitees, raced, and was missing from offboarding                                    | Serializable check on activated HR, applied on all three paths                             | E2E (direct offboarding)                    |
| P1       | OTP guess limit reset on every resend, and parallel guesses could exceed it                                                     | Attempt claimed before comparing; 15 failures per hour across rotated codes                | E2E                                         |
| P1       | Employees could see their own offboarding plan and tenant-wide operational counts                                               | Filtered                                                                                   | E2E                                         |
| P1       | Live OTP codes and activation links stayed in the outbox after permanent failure                                                | Payload redacted on `FAILED`; retry refuses redacted rows                                  | Unit                                        |
| P2       | Activation and reset tokens were check-then-act, so two concurrent uses could both succeed                                      | Claimed atomically inside the transaction                                                  | Existing E2E only; race not directly tested |
| P2       | A suspended user with a pending invitation could be reactivated                                                                 | Refused                                                                                    | Not separately tested                       |
| P2       | Password reset did not clear lockout, despite the lock message recommending it                                                  | Cleared                                                                                    | Not separately tested                       |
| P3       | Platform response returned the invitation token hash; subscriptions returned provider IDs to any employee                       | Removed                                                                                    | Not separately tested                       |
| P3       | An unauthenticated scanner could grow metrics memory with random paths                                                          | Unmatched requests share one label                                                         | Not separately tested                       |
| P3       | A malformed `j:` cookie returned 500 instead of 401                                                                             | Non-string tokens rejected                                                                 | Not separately tested                       |

Fixed in the resume session: engagement trends sliced responses by the caller's date range, so two ranges differing by one response revealed that person's score (P1). Trends now report whole pulses after they close. Tested by E2E.

Also fixed: `GET /engagement/pulses/:id/analytics` served live scores and comments on open pulses, so polling revealed each new answer (P1). Open pulses now return only the response count, on every surface checked. Tested by E2E, including the case of responses 5 and 6 arriving. Results for a closed pulse need its threshold, and comments are returned sorted.

## Policy decisions made, for your review

These follow `PRODUCT_ACCESS_MATRIX.md` and the principles in the review brief, but you may want to change them.

1. **Self-approval covers editors and submitters, not just authors.** The plan's named owner may still approve, because HR commonly proposes a plan that an Executive owns. Rejecting your own plan is allowed.
2. **An organization with one Executive who authors a plan cannot approve it.** They need HR to prepare it, or a second Executive. Delegation is a backlog item.
3. **A sole-HR tenant can still decide its own requests,** because blocking would stop the tenant operating. The audit log shows who decided for whom.
4. **Offers now reserve seats.** An opening with one seat allows one outstanding offer, so a "backup offer" requires rejecting the first. The expansion document proposed this.
5. **Executive people-directory access is unchanged.** The matrix is ambiguous, and existing tests rely on it. See the open item below.

## Open findings

Confirmed by code tracing, not yet fixed. See `PRIORITIZED_BACKLOG.md`.

| Severity | Finding                                                                                                                                                     |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1       | User enumeration: lockout message, login timing, and password-reset resend behaviour differ for real accounts                                               |
| P1       | The throttler may see one proxy IP on the documented Vercel-to-Render path, so tenants could share a login limit. Needs a runtime check in that environment |
| P2       | Employees can delete HR-issued documents about themselves; fixing it needs an uploader column                                                               |
| P2       | Payroll maker-checker is by role only, and the approval is read-then-update                                                                                 |
| P2       | Anyone can repeatedly lock an account for 15 minutes; forgot-password has no per-account cooldown                                                           |
| P2       | 35 MB JSON bodies are parsed before authentication                                                                                                          |
| P2       | A live invitation token can reach logs on a failed `GET auth/invitations/:token`                                                                            |
| P2       | Platform token sits in `sessionStorage` while CSP allows inline scripts                                                                                     |
| P2       | Tenant foreign keys are not composite, so isolation relies on application code alone                                                                        |

Lower-risk engagement inference still open, none of it fixed: a threshold as low as 3 can reveal unanimous scores in a small department, and someone holding both a department and an organization view could compare the two aggregates of a closed pulse. See backlog item 1.

## Not assessed

Runtime behaviour on the real hosting path, CSP in a browser, dependency supply-chain beyond `pnpm audit`, secrets in provider dashboards, and anything needing a live penetration test.
