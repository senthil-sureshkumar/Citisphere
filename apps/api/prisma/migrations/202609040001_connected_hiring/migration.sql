ALTER TABLE "LifecyclePlan" ADD COLUMN "templateId" TEXT;
ALTER TABLE "JobApplication" ADD COLUMN "employeeId" TEXT;
ALTER TABLE "JobApplication" ADD COLUMN "convertedAt" TIMESTAMP(3);

CREATE TABLE "LifecycleTemplate" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" "LifecycleType" NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LifecycleTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LifecycleTemplateTask" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "templateId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "offsetDays" INTEGER NOT NULL DEFAULT 0,
  "sortOrder" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LifecycleTemplateTask_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LifecycleTemplate_organizationId_code_key" ON "LifecycleTemplate"("organizationId", "code");
CREATE INDEX "LifecycleTemplate_organizationId_type_active_idx" ON "LifecycleTemplate"("organizationId", "type", "active");
CREATE UNIQUE INDEX "LifecycleTemplateTask_templateId_sortOrder_key" ON "LifecycleTemplateTask"("templateId", "sortOrder");
CREATE INDEX "LifecycleTemplateTask_organizationId_templateId_idx" ON "LifecycleTemplateTask"("organizationId", "templateId");
CREATE UNIQUE INDEX "JobApplication_employeeId_key" ON "JobApplication"("employeeId");
CREATE INDEX "LifecyclePlan_organizationId_templateId_idx" ON "LifecyclePlan"("organizationId", "templateId");

ALTER TABLE "LifecycleTemplate" ADD CONSTRAINT "LifecycleTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LifecycleTemplateTask" ADD CONSTRAINT "LifecycleTemplateTask_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "LifecycleTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LifecyclePlan" ADD CONSTRAINT "LifecyclePlan_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "LifecycleTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "JobApplication" ADD CONSTRAINT "JobApplication_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
