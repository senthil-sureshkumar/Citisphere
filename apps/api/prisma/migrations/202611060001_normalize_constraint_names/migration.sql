-- Names only: no structural change. Aligns names PostgreSQL truncated at 63 characters with the Prisma schema,
-- so that "prisma migrate diff" can act as a real drift check in CI.

-- RenameForeignKey
ALTER TABLE "EmployeeWorkforceFact" RENAME CONSTRAINT "EmployeeWorkforceFact_employeeId_fkey" TO "EmployeeWorkforceFact_organizationId_employeeId_fkey";

-- RenameIndex
ALTER INDEX "EmployeeWorkforceFact_organizationId_departmentId_effectiveAt_i" RENAME TO "EmployeeWorkforceFact_organizationId_departmentId_effective_idx";

-- RenameIndex
ALTER INDEX "EmployeeWorkforceFact_organizationId_previousDepartmentId_effec" RENAME TO "EmployeeWorkforceFact_organizationId_previousDepartmentId_e_idx";

-- RenameIndex
ALTER INDEX "EngagementResponse_organizationId_pulseId_departmentId_createdA" RENAME TO "EngagementResponse_organizationId_pulseId_departmentId_crea_idx";

-- RenameIndex
ALTER INDEX "RecruitmentDemand_organizationId_departmentId_status_createdAt_" RENAME TO "RecruitmentDemand_organizationId_departmentId_status_create_idx";

-- RenameIndex
ALTER INDEX "WorkforceScenario_organizationId_departmentId_isLatest_updatedA" RENAME TO "WorkforceScenario_organizationId_departmentId_isLatest_upda_idx";
