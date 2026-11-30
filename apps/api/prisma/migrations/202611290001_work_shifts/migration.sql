-- Work shifts, per-employee shift assignment, and optional check-in location.
-- Additive: new table plus nullable columns, so existing attendance and employee rows are unchanged.
CREATE TABLE "WorkShift" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "endMinute" INTEGER NOT NULL,
    "graceMinutes" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkShift_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WorkShift_organizationId_name_key" ON "WorkShift"("organizationId", "name");

ALTER TABLE "WorkShift" ADD CONSTRAINT "WorkShift_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Employee" ADD COLUMN "shiftId" TEXT;

ALTER TABLE "Employee" ADD CONSTRAINT "Employee_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "WorkShift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AttendanceEntry" ADD COLUMN "checkInLatitude" DECIMAL(8,3),
ADD COLUMN "checkInLongitude" DECIMAL(9,3);
