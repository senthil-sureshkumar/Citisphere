# Review of the two pending migrations

Date: 2026-11-12. **Status: reviewed and rehearsed on disposable copies of a dump of the real demo database. Neither migration has been applied to the demo database, and none will be until you approve separately.**

## The two migrations

### `202611060001_normalize_constraint_names`

Renames one foreign key and five indexes. PostgreSQL truncates identifiers to 63 characters, and the earlier migrations asked for longer names, so the live names differ from the names Prisma expects. The rename lets `prisma migrate diff` act as a reliable drift check (the CI job relies on it).

| Object (table)                                                                                          | Old name (as created)                   | New name                                               |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------ |
| foreign key on `EmployeeWorkforceFact`                                                                  | `EmployeeWorkforceFact_employeeId_fkey` | `EmployeeWorkforceFact_organizationId_employeeId_fkey` |
| five indexes on `EmployeeWorkforceFact`, `EngagementResponse`, `RecruitmentDemand`, `WorkforceScenario` | the truncated 63-character names        | the names Prisma generates (see the migration file)    |

- **Effect:** names only. No column, type, constraint definition, index definition or row changes. Each rename takes a very short `ACCESS EXCLUSIVE` lock on its table.
- **Compatibility:** no application code, raw query, script or monitoring file refers to these names (searched `apps`, `infrastructure`, `scripts`). Old and new application code both work before and after.

### `202611120001_document_uploader`

Adds a nullable `uploadedByUserId` column to `EmployeeDocument` with a foreign key to `User` (`ON DELETE SET NULL`).

- **Effect:** metadata-only column add (no default, no rewrite). Adding the foreign key validates existing rows (all `NULL`) and holds a brief `SHARE ROW EXCLUSIVE` lock on `EmployeeDocument` and `User`, which blocks writes to those two tables for the moment it takes.
- **No backfill.** Existing documents keep `NULL`, meaning "provenance unknown", which the application treats as HR-issued. No uploader is invented.
- **Order with the application:** run the migration **before** the new application build. The new build reads and writes the column, so document queries fail against the old schema. The old build works against the new schema (it ignores the extra nullable column).

The two migrations do not depend on each other.

## Target identity (confirmed without exposing credentials)

A script read the connection setting from `.env` into a process variable and printed only the host, port and database name, then ran one read-only query. Result:

| Item               | Value                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| Server             | PostgreSQL 18.4, the Windows service `postgresql-x64-18`, `localhost:5432`                     |
| Database           | `citisphere`                                                                                   |
| Migrations applied | 26, latest `202610240001_goal_progress_states`; the two under review are the only ones pending |
| Data               | 62 employees, 2 documents, 50 tables                                                           |

Note: a second server, the Docker Compose `citisphere-postgres-1`, also answers on port 5432 (IPv6). It holds a different, older database (14 migrations). `localhost` can resolve to either, so before applying anything run `pnpm exec prisma migrate status` in `apps/api` and check its first lines show database `citisphere`, 26 applied, on the server you mean.

## Backup

`pg_dump --format=custom --no-owner` (PostgreSQL 18 client, read-only) wrote `backups/demo-pre-migration-2026-11-12.dump` (287 KB, 51 tables of data in the archive listing, SHA-256 starts `0e6f279a`). `backups/` is git-ignored. Restore it with a PostgreSQL 18 `pg_restore`; an older client may refuse an archive made by a newer one.

## Rehearsal

Everything ran in a disposable `postgres:18-alpine` container (`citisphere-audit-pg18`, port 55433, no volumes), two restores of the dump (`demo_copy_deploy` and `demo_copy_sql`). The demo database was only read (the dump and one snapshot query).

| Step                                                                                                                  | Result                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Restore fidelity: per-table row count and content hash on the live demo database versus the restored copy (50 checks) | Identical                                                                                                                          |
| `prisma migrate deploy` on `demo_copy_deploy`                                                                         | Exactly the two pending migrations applied, "All migrations have been successfully applied", `migrate status` up to date           |
| `prisma migrate diff` against `schema.prisma` after deploy                                                            | No difference                                                                                                                      |
| Row counts and content hashes of every table after deploy, including the 2 existing documents' original columns       | Identical to before. The 2 documents have `uploadedByUserId` NULL                                                                  |
| `pg_dump --schema-only` before versus after                                                                           | Differences are only: the new column, the new foreign key, the one renamed foreign key and five renamed indexes                    |
| Time to apply each migration by hand on the copy                                                                      | About 0.5 s each, including `docker exec` overhead; this database is small                                                         |
| The rollback script below, run on a copy                                                                              | Original schema restored exactly (`pg_dump --schema-only` identical) and row counts and hashes identical to the live demo database |
| Undo then re-apply with Prisma (delete the two bookkeeping rows, `migrate deploy`)                                    | Both migrations applied again, no drift                                                                                            |

Not rehearsed: running the migrations while the application is serving traffic. Stop the application first; the locks are brief but the old build should not be writing documents during the foreign key step.

## Recovery plan for the real demo database

Run these yourself, only after you approve.

1. **Confirm the target:** `cd apps/api; pnpm exec prisma migrate status`. Check database `citisphere`, 26 applied, two pending.
2. **Take a fresh backup immediately before** (the one above is from 2026-11-12 and will be stale): `pg_dump --format=custom --no-owner --file backups/demo-before-migration-<date>.dump "<demo connection string>"`, then `pg_restore --list` it. Do not paste the connection string anywhere.
3. **Stop the application, apply, start the new build:** `pnpm db:deploy` (about a second here).
4. **Verify:** `prisma migrate status` says up to date; open the documents screen and list a document.

**If a migration fails part-way:** Prisma marks it failed and stops. Fix the cause, then `prisma migrate resolve --rolled-back <name>` (valid only for a migration in a failed state) and re-run, or restore the backup.

**To undo after a successful migration** (schema only; documents and files are untouched), run this in `psql` against the demo database:

```sql
BEGIN;
ALTER TABLE "EmployeeDocument" DROP CONSTRAINT "EmployeeDocument_uploadedByUserId_fkey";
ALTER TABLE "EmployeeDocument" DROP COLUMN "uploadedByUserId";
ALTER TABLE "EmployeeWorkforceFact" RENAME CONSTRAINT "EmployeeWorkforceFact_organizationId_employeeId_fkey" TO "EmployeeWorkforceFact_employeeId_fkey";
ALTER INDEX "EmployeeWorkforceFact_organizationId_departmentId_effective_idx" RENAME TO "EmployeeWorkforceFact_organizationId_departmentId_effectiveAt_i";
ALTER INDEX "EmployeeWorkforceFact_organizationId_previousDepartmentId_e_idx" RENAME TO "EmployeeWorkforceFact_organizationId_previousDepartmentId_effec";
ALTER INDEX "EngagementResponse_organizationId_pulseId_departmentId_crea_idx" RENAME TO "EngagementResponse_organizationId_pulseId_departmentId_createdA";
ALTER INDEX "RecruitmentDemand_organizationId_departmentId_status_create_idx" RENAME TO "RecruitmentDemand_organizationId_departmentId_status_createdAt_";
ALTER INDEX "WorkforceScenario_organizationId_departmentId_isLatest_upda_idx" RENAME TO "WorkforceScenario_organizationId_departmentId_isLatest_updatedA";
COMMIT;
DELETE FROM _prisma_migrations WHERE migration_name IN ('202611120001_document_uploader', '202611060001_normalize_constraint_names');
```

The final `DELETE` is what tells Prisma the migrations are no longer applied. (`migrate resolve --rolled-back` refuses a migration that finished successfully; that was tested and does not work for this case.) Dropping the column loses only the uploader identity of documents uploaded after the migration. A full restore from the dump is the alternative if anything else looks wrong.
