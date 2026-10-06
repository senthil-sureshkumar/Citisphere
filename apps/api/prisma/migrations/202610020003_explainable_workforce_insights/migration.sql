CREATE TYPE "WorkforceInsightType" AS ENUM (
  'HEADCOUNT_DECLINE',
  'INCREASING_EXITS',
  'HIGH_LEAVE_ACTIVITY',
  'DECLINING_ENGAGEMENT',
  'LOW_REVIEW_COMPLETION',
  'HIRING_GAP'
);

CREATE TYPE "WorkforceInsightSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE "WorkforceInsightStatus" AS ENUM ('OPEN', 'RESOLVED');

CREATE TABLE "WorkforceInsight" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "departmentId" TEXT,
  "teamId" TEXT,
  "type" "WorkforceInsightType" NOT NULL,
  "severity" "WorkforceInsightSeverity" NOT NULL,
  "status" "WorkforceInsightStatus" NOT NULL DEFAULT 'OPEN',
  "explanation" TEXT NOT NULL,
  "evidence" JSONB NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkforceInsight_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkforceInsight_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "WorkforceInsight_fingerprint_key" ON "WorkforceInsight"("fingerprint");
CREATE INDEX "WorkforceInsight_organizationId_status_detectedAt_idx"
  ON "WorkforceInsight"("organizationId", "status", "detectedAt");
CREATE INDEX "WorkforceInsight_organizationId_departmentId_status_idx"
  ON "WorkforceInsight"("organizationId", "departmentId", "status");
CREATE INDEX "WorkforceInsight_organizationId_teamId_status_idx"
  ON "WorkforceInsight"("organizationId", "teamId", "status");
CREATE INDEX "WorkforceInsight_organizationId_type_status_idx"
  ON "WorkforceInsight"("organizationId", "type", "status");
