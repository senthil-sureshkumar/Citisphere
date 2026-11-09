# Maturity scorecard

An engineering judgement from one review, not a certification. It scores the code as of 2026-11-06, after this review's changes.

## Rubric

| Score | Meaning                                                                  |
| ----- | ------------------------------------------------------------------------ |
| 0     | Absent                                                                   |
| 1     | Prototype: works on the happy path, with known serious defects           |
| 2     | Functional: main flows work, with significant gaps or weak verification  |
| 3     | Solid: correct on main and adversarial flows, verified, with known gaps  |
| 4     | Production-grade: verified in a real environment, operated and monitored |
| 5     | Exemplary: independently assessed and sustained over time                |

A 4 or above requires evidence from a real production environment, which does not exist yet.

## Scores

| Category                             | Weight | Before | After | Main evidence                                                                                                   |
| ------------------------------------ | ------ | ------ | ----- | --------------------------------------------------------------------------------------------------------------- |
| Architecture and maintainability     | 15%    | 2.5    | 2.5   | Good boundaries and foundations; duplicated authorization, very large files and CSS                             |
| Security and authorization           | 20%    | 1.5    | 3     | Strong tenant isolation and sessions; serious scope gaps now closed; open P1s; no independent test              |
| Backend and domain correctness       | 15%    | 2      | 3     | Transactions and state machines now hold under concurrency; some domain gaps remain                             |
| Database and historical correctness  | 10%    | 2      | 2.5   | Effective-dated facts and coverage improved; joins and exits still do not reconcile; plain foreign keys         |
| Frontend and UX                      | 10%    | 2      | 2     | Broad and honest about data; fragile error handling, accessibility gaps, no tests. Not re-verified in a browser |
| Product differentiation and workflow | 10%    | 3      | 3.5   | The chain is real and now measures outcomes; recorded reviews and amendments missing                            |
| Testing and reliability              | 10%    | 2      | 3     | 90 real-database E2E tests, now in CI config; no frontend or real-SMTP tests                                    |
| Production readiness and operations  | 10%    | 1.5    | 2     | Good configuration validation and health checks. **Hosted behaviour NOT VERIFIED**; no production backup path   |

**Weighted score:** about 2.0 before, about 2.7 after, out of 5. The half points reflect judgement and should not be read as precise.

## Current level

**Controlled alpha: a strong prototype with several production-quality foundations.** It is suitable for demonstration and evaluation with fictional data. It is not ready for real employee data.

- **Unusually strong:** the connected decision chain, deterministic and evidence-carrying insights, effective-dated history, and honesty about missing data.
- **Production-quality foundations:** session handling, tenant-scoped queries, the transactional outbox design, and migration discipline.
- **Still prototype-level:** payroll, entitlement and billing, production backup and restore, accessibility, frontend error handling, and frontend testing.

## Top engineering priorities

1. Close the remaining P1 security items, especially user enumeration.
2. Replace per-service authorization helpers with one policy layer, so scope cannot drift again.
3. Run the web app through a browser test of the golden chain; the frontend has no automated tests.
4. Record outcome reviews, which completes the product's central loop.
5. Establish production backup and restore, then commission an independent penetration test.
