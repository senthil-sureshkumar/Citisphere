ALTER TABLE "Employee"
ADD COLUMN "dateOfBirth" DATE;

CREATE TABLE "EmployeeProfilePhoto" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeProfilePhoto_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmployeeProfilePhoto_employeeId_key" ON "EmployeeProfilePhoto"("employeeId");
CREATE INDEX "EmployeeProfilePhoto_organizationId_employeeId_idx" ON "EmployeeProfilePhoto"("organizationId", "employeeId");

ALTER TABLE "EmployeeProfilePhoto"
ADD CONSTRAINT "EmployeeProfilePhoto_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EmployeeProfilePhoto"
ADD CONSTRAINT "EmployeeProfilePhoto_employeeId_fkey"
FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
