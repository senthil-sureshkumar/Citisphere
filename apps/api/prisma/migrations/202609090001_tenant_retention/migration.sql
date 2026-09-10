ALTER TABLE "Organization"
  ADD COLUMN "deletionRequestedAt" TIMESTAMP(3),
  ADD COLUMN "deletionRequestedBy" TEXT,
  ADD COLUMN "deletionReason" TEXT,
  ADD COLUMN "purgeAfter" TIMESTAMP(3);

CREATE INDEX "Organization_status_purgeAfter_idx" ON "Organization"("status", "purgeAfter");
