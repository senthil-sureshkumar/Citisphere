CREATE TYPE "WorkforceHistoryEventType" AS ENUM (
  'BASELINE',
  'EMPLOYMENT_START',
  'STATUS_CHANGE',
  'ASSIGNMENT_CHANGE',
  'EMPLOYMENT_END'
);

CREATE TABLE "EmployeeWorkforceFact" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "eventType" "WorkforceHistoryEventType" NOT NULL,
  "status" "EmployeeStatus",
  "active" BOOLEAN,
  "departmentId" TEXT,
  "departmentName" TEXT,
  "teamId" TEXT,
  "teamName" TEXT,
  "previousStatus" "EmployeeStatus",
  "previousDepartmentId" TEXT,
  "previousDepartmentName" TEXT,
  "previousTeamId" TEXT,
  "previousTeamName" TEXT,
  "effectiveAt" TIMESTAMP(3) NOT NULL,
  "source" TEXT NOT NULL,
  "sourceKey" TEXT NOT NULL,
  "recordedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmployeeWorkforceFact_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmployeeWorkforceFact_sourceKey_key" ON "EmployeeWorkforceFact"("sourceKey");
CREATE UNIQUE INDEX "Employee_organizationId_id_key" ON "Employee"("organizationId", "id");
CREATE INDEX "EmployeeWorkforceFact_organizationId_effectiveAt_idx"
  ON "EmployeeWorkforceFact"("organizationId", "effectiveAt");
CREATE INDEX "EmployeeWorkforceFact_organizationId_employeeId_effectiveAt_idx"
  ON "EmployeeWorkforceFact"("organizationId", "employeeId", "effectiveAt");
CREATE INDEX "EmployeeWorkforceFact_organizationId_departmentId_effectiveAt_idx"
  ON "EmployeeWorkforceFact"("organizationId", "departmentId", "effectiveAt");
CREATE INDEX "EmployeeWorkforceFact_organizationId_previousDepartmentId_effectiveAt_idx"
  ON "EmployeeWorkforceFact"("organizationId", "previousDepartmentId", "effectiveAt");
CREATE INDEX "EmployeeWorkforceFact_organizationId_teamId_effectiveAt_idx"
  ON "EmployeeWorkforceFact"("organizationId", "teamId", "effectiveAt");

ALTER TABLE "EmployeeWorkforceFact"
  ADD CONSTRAINT "EmployeeWorkforceFact_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeWorkforceFact"
  ADD CONSTRAINT "EmployeeWorkforceFact_employeeId_fkey"
  FOREIGN KEY ("organizationId", "employeeId") REFERENCES "Employee"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "EmployeeWorkforceFact" (
  "id",
  "organizationId",
  "employeeId",
  "eventType",
  "status",
  "active",
  "departmentId",
  "departmentName",
  "teamId",
  "teamName",
  "effectiveAt",
  "source",
  "sourceKey"
)
SELECT
  'baseline_' || md5(employee."organizationId" || ':' || employee."id"),
  employee."organizationId",
  employee."id",
  'BASELINE'::"WorkforceHistoryEventType",
  employee."status",
  employee."status" IN ('ACTIVE', 'LEAVE_OF_ABSENCE'),
  employee."departmentId",
  department."name",
  employee."teamId",
  team."name",
  CURRENT_TIMESTAMP,
  'MIGRATION_BASELINE',
  'migration-baseline:' || employee."id"
FROM "Employee" employee
LEFT JOIN "Department" department ON department."id" = employee."departmentId"
LEFT JOIN "Team" team ON team."id" = employee."teamId";

INSERT INTO "EmployeeWorkforceFact" (
  "id",
  "organizationId",
  "employeeId",
  "eventType",
  "status",
  "active",
  "effectiveAt",
  "source",
  "sourceKey"
)
SELECT
  'start_' || md5(employee."organizationId" || ':' || employee."id"),
  employee."organizationId",
  employee."id",
  'EMPLOYMENT_START'::"WorkforceHistoryEventType",
  NULL,
  NULL,
  employee."joinedAt",
  'MIGRATION_JOINED_AT',
  'migration-joined-at:' || employee."id"
FROM "Employee" employee;
