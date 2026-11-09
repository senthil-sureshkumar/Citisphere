# Product gap analysis

Compares the documents with the repository as of 2026-11-06.

## Source documents

All Markdown and text files in `docs/` were read, plus `README.md`, `PROJECT_OVERVIEW.md` and `PRODUCT_MASTER_PLAN.md`. The two supplied documents are present as:

- `docs/Pasted text (2).txt`: the Complete Project Learning Guide
- `docs/Pasted text(20261106-094130).txt`: the Product Expansion direction

The `docs/product-pack/*.docx` files were not read.

## Documentation claims versus reality

| Claim                                                           | Where                                   | Finding                                                                                               | Status        |
| --------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------- |
| 26 migrations                                                   | Learning Guide                          | 26 present and in sync with the schema                                                                | Accurate      |
| 204 unit tests, 28 suites                                       | Learning Guide                          | Matched at baseline                                                                                   | Accurate      |
| 40 E2E tests pass                                               | Learning Guide                          | 36 of 40 at baseline: a date-dependent test had expired, one failure cascaded, and one test was flaky | Outdated      |
| "No known P0/P1/P2 functional defects remain"                   | Learning Guide                          | Self-approval, Executive pay exposure and others were present                                         | Incorrect     |
| "HR proposes; Executive approves" as separation of duties       | Learning Guide, Workflow                | True only for HR; an Executive author could approve their own plan                                    | Was partial   |
| Executives have "aggregate" access only                         | Access Matrix                           | Executives could read individual pay, reviews, leave and attendance                                   | Was incorrect |
| No known vulnerabilities                                        | Implementation Status                   | 37 production advisories, 4 critical, at baseline                                                     | Outdated      |
| Sensitive payload redaction                                     | Learning Guide                          | Only after successful delivery, not after permanent failure                                           | Was partial   |
| Maximum five OTP attempts                                       | Learning Guide                          | Per challenge, and refreshed by resending                                                             | Was partial   |
| "Prevents removing the last valid organization HR"              | Learning Guide                          | Only on one of three paths                                                                            | Was partial   |
| 139 unit tests; 43 tests                                        | Implementation Status; Release Evidence | Older snapshots                                                                                       | Outdated      |
| Scenarios include expected exits, transfers                     | Expansion doc (proposal)                | Only add, remove and hiring-target adjustment exist                                                   | Proposed      |
| Roles such as Manager, permissions engine, workflow engine, SSO | Master Plan                             | Not implemented; manager is a relationship used only in a few decisions                               | Proposed      |
| Hosted deployment                                               | Deployment docs                         | Configuration exists; no deployment was verified here                                                 | Not verified  |

`IMPLEMENTATION_STATUS.md` and `TECHNICAL_RELEASE_EVIDENCE.md` are dated snapshots. `docs/engineering-review/` is now the current record.

## Expansion recommendations

Evaluated against the code. "Now" means worth doing next; nothing here was rebuilt if it already existed.

### A. Evidence and intelligence

| Item                         | Status  | Decision                                                                                                  |
| ---------------------------- | ------- | --------------------------------------------------------------------------------------------------------- |
| Data coverage indicators     | Partial | Headcount history reports coverage honestly, now fixed. Extend to attendance and review coverage: **now** |
| Metric lineage               | Partial | `methodology` text exists; included and excluded counts do not. **Now**                                   |
| Data-quality conditions      | Missing | Fits the existing rule engine. Unlinked openings are the first candidate. **Now**                         |
| Insight ownership, lifecycle | Partial | Only OPEN and RESOLVED. Needs a migration. Defer until after outcome reviews                              |
| Related-condition grouping   | Missing | Defer                                                                                                     |

### B. Decision support

| Item                    | Status      | Decision                                                                           |
| ----------------------- | ----------- | ---------------------------------------------------------------------------------- |
| Side-by-side comparison | Partial     | Compares one scenario against its previous version, not arbitrary options. **Now** |
| Assumption register     | Missing     | Defer; needs owner and source fields                                               |
| Sensitivity analysis    | Partial     | Add and remove only. Defer                                                         |
| Version comparison      | Implemented | `GET /scenarios/:id/compare`; keep                                                 |
| Decision packets        | Partial     | The decision trace now covers most of the content. Add a pre-approval view         |

### C. Governance

| Item                     | Status                     | Decision                                                                                          |
| ------------------------ | -------------------------- | ------------------------------------------------------------------------------------------------- |
| Plan milestones          | Missing                    | Defer                                                                                             |
| Approved-plan amendments | Missing                    | **Now, after outcome review.** Approved plans cannot change at all today, which is safe but rigid |
| Approval segregation     | Implemented in this review | Delegation is still missing                                                                       |
| Exception handling       | Partial                    | The over-capacity message now names the route forward                                             |
| Decision traceability    | Implemented in this review | `GET /workforce-plans/:id/trace`                                                                  |

### D. Recruitment integrity

| Item                         | Status                     | Decision                                                               |
| ---------------------------- | -------------------------- | ---------------------------------------------------------------------- |
| Demand-to-opening allocation | Missing                    | One demand maps to one opening, enforced by a unique constraint. Defer |
| Capacity reservations        | Implemented in this review | Derived from offers and hires, no new table                            |
| Capacity-safe transitions    | Implemented in this review | Serializable, with concurrency tests                                   |
| Demand amendment workflow    | Missing                    | Depends on plan amendments                                             |
| Effective-dated mobility     | Partial                    | Moves write facts; no planned or future-dated move. Defer              |

### E. Outcome measurement

| Item                       | Status                     | Decision                                                                                      |
| -------------------------- | -------------------------- | --------------------------------------------------------------------------------------------- |
| Planned versus actual      | Implemented in this review | Computed from facts, and "cannot be verified" when history does not cover the date            |
| Hiring completion, time    | Partial                    | Fill counts and days from decision to latest hire. No planned duration to compare against yet |
| Plan outcome reviews       | Partial                    | `reviewDue` is computed. The recorded human review needs a table: **next**                    |
| Unresolved capacity gaps   | Partial                    | Visible per plan as `GAP_REMAINING`; not yet an insight                                       |
| Feedback into intelligence | Implemented                | Hires write facts. A gap-remaining insight would complete it                                  |

### F. Executive experience

| Item                          | Status                     | Decision                                                                                       |
| ----------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------- |
| Decision-oriented homepage    | Partial                    | Plans appear, but not as a queue. **Now**                                                      |
| Pending approval queue        | Partial                    | Filtered list exists. `decisionEligibility` now lets it show only plans this person can decide |
| Evidence-linked notifications | Missing                    | Defer                                                                                          |
| Plan and outcome status       | Implemented in this review | On plan detail, not yet the homepage                                                           |
| Privacy-preserving views      | Implemented in this review | Individual records removed; people directory left open                                         |

## Prototype-level areas

- Payroll is an internal preparation and approval flow with no provider integration.
- Backup and restore scripts only target the development Compose stack.
- Plans are packaging plus a seat limit, with no entitlement enforcement or billing.
- Accessibility has had no full audit.
