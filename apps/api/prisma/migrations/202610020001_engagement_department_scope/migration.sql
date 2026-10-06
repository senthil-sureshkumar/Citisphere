ALTER TABLE "EngagementResponse" ADD COLUMN "departmentId" TEXT;

CREATE INDEX "EngagementResponse_organizationId_pulseId_departmentId_createdAt_idx"
ON "EngagementResponse"("organizationId", "pulseId", "departmentId", "createdAt");

ALTER TABLE "EngagementResponse"
ADD CONSTRAINT "EngagementResponse_departmentId_fkey"
FOREIGN KEY ("departmentId") REFERENCES "Department"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
