ALTER TABLE "LeavePolicy" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "Holiday" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "holidayDate" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Holiday_organizationId_holidayDate_key" ON "Holiday"("organizationId", "holidayDate");
CREATE INDEX "Holiday_organizationId_holidayDate_idx" ON "Holiday"("organizationId", "holidayDate");
ALTER TABLE "Holiday" ADD CONSTRAINT "Holiday_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
