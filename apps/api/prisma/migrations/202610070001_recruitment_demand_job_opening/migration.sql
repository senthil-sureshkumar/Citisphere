-- Preserve the reviewed position count on a job opening and link openings
-- created from approved recruitment demand without affecting existing jobs.
ALTER TABLE "JobOpening"
ADD COLUMN "headcount" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "recruitmentDemandId" TEXT;

ALTER TABLE "JobOpening"
ADD CONSTRAINT "JobOpening_headcount_positive" CHECK ("headcount" > 0);

CREATE UNIQUE INDEX "JobOpening_recruitmentDemandId_key" ON "JobOpening"("recruitmentDemandId");

ALTER TABLE "JobOpening"
ADD CONSTRAINT "JobOpening_recruitmentDemandId_fkey"
FOREIGN KEY ("recruitmentDemandId") REFERENCES "RecruitmentDemand"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
