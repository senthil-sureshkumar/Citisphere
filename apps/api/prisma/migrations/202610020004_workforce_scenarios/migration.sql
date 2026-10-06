CREATE TYPE "WorkforceScenarioStatus" AS ENUM ('DRAFT', 'READY', 'ARCHIVED', 'SUPERSEDED');

CREATE TABLE "WorkforceScenario" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "departmentId" TEXT,
  "groupId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "baselineFrom" DATE NOT NULL,
  "baselineTo" DATE NOT NULL,
  "assumptions" JSONB NOT NULL,
  "baselineSnapshot" JSONB NOT NULL,
  "result" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" "WorkforceScenarioStatus" NOT NULL DEFAULT 'DRAFT',
  "isLatest" BOOLEAN NOT NULL DEFAULT true,
  "createdByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkforceScenario_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkforceScenario_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkforceScenario_departmentId_fkey"
    FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "WorkforceScenario_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "WorkforceScenario_organizationId_groupId_version_key"
  ON "WorkforceScenario"("organizationId", "groupId", "version");
CREATE INDEX "WorkforceScenario_organizationId_isLatest_updatedAt_idx"
  ON "WorkforceScenario"("organizationId", "isLatest", "updatedAt");
CREATE INDEX "WorkforceScenario_organizationId_departmentId_isLatest_updatedAt_idx"
  ON "WorkforceScenario"("organizationId", "departmentId", "isLatest", "updatedAt");
CREATE INDEX "WorkforceScenario_organizationId_status_updatedAt_idx"
  ON "WorkforceScenario"("organizationId", "status", "updatedAt");
