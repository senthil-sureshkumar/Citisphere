-- CreateEnum
CREATE TYPE "RecruitmentDemandStatus" AS ENUM ('OPEN', 'FULFILLED', 'CANCELLED');

-- CreateTable
CREATE TABLE "RecruitmentDemand" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "departmentId" TEXT,
    "workforcePlanId" TEXT NOT NULL,
    "requiredHeadcount" INTEGER NOT NULL,
    "teamAllocation" JSONB,
    "status" "RecruitmentDemandStatus" NOT NULL DEFAULT 'OPEN',
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecruitmentDemand_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RecruitmentDemand_workforcePlanId_key" ON "RecruitmentDemand"("workforcePlanId");

-- CreateIndex
CREATE INDEX "RecruitmentDemand_organizationId_status_createdAt_idx" ON "RecruitmentDemand"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "RecruitmentDemand_organizationId_departmentId_status_createdAt_idx" ON "RecruitmentDemand"("organizationId", "departmentId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "RecruitmentDemand" ADD CONSTRAINT "RecruitmentDemand_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentDemand" ADD CONSTRAINT "RecruitmentDemand_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentDemand" ADD CONSTRAINT "RecruitmentDemand_workforcePlanId_fkey" FOREIGN KEY ("workforcePlanId") REFERENCES "WorkforcePlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentDemand" ADD CONSTRAINT "RecruitmentDemand_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
