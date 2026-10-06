CREATE TYPE "WorkforcePlanStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'ARCHIVED');
CREATE TYPE "WorkforcePlanApprovalState" AS ENUM ('NOT_SUBMITTED', 'PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "WorkforcePlan" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "departmentId" TEXT,
  "selectedScenarioId" TEXT,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "planningPeriodStart" DATE NOT NULL,
  "planningPeriodEnd" DATE NOT NULL,
  "baselineDate" DATE NOT NULL,
  "currentHeadcount" INTEGER NOT NULL,
  "targetHeadcount" INTEGER NOT NULL,
  "requiredChange" INTEGER NOT NULL,
  "workforceGap" INTEGER NOT NULL,
  "baselineSnapshot" JSONB NOT NULL,
  "departmentAllocation" JSONB,
  "teamAllocation" JSONB,
  "ownerUserId" TEXT NOT NULL,
  "status" "WorkforcePlanStatus" NOT NULL DEFAULT 'DRAFT',
  "approvalState" "WorkforcePlanApprovalState" NOT NULL DEFAULT 'NOT_SUBMITTED',
  "decisionByUserId" TEXT,
  "decisionAt" TIMESTAMP(3),
  "decisionReason" TEXT,
  "createdByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkforcePlan_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkforcePlan_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkforcePlan_departmentId_fkey"
    FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "WorkforcePlan_selectedScenarioId_fkey"
    FOREIGN KEY ("selectedScenarioId") REFERENCES "WorkforceScenario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "WorkforcePlan_ownerUserId_fkey"
    FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WorkforcePlan_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WorkforcePlan_decisionByUserId_fkey"
    FOREIGN KEY ("decisionByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "WorkforcePlan_organizationId_status_updatedAt_idx"
  ON "WorkforcePlan"("organizationId", "status", "updatedAt");
CREATE INDEX "WorkforcePlan_organizationId_departmentId_status_updatedAt_idx"
  ON "WorkforcePlan"("organizationId", "departmentId", "status", "updatedAt");
CREATE INDEX "WorkforcePlan_organizationId_ownerUserId_status_idx"
  ON "WorkforcePlan"("organizationId", "ownerUserId", "status");
CREATE INDEX "WorkforcePlan_organizationId_selectedScenarioId_idx"
  ON "WorkforcePlan"("organizationId", "selectedScenarioId");
