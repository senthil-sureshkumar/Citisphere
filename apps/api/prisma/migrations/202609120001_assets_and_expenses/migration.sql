CREATE TYPE "AssetStatus" AS ENUM ('AVAILABLE', 'ASSIGNED', 'MAINTENANCE', 'RETIRED');
CREATE TYPE "ExpenseStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'PAID');

CREATE TABLE "CompanyAsset" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT,
  "assetTag" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "serialNumber" TEXT,
  "status" "AssetStatus" NOT NULL DEFAULT 'AVAILABLE',
  "assignedAt" TIMESTAMP(3),
  "returnedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CompanyAsset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExpenseClaim" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "incurredOn" DATE NOT NULL,
  "description" TEXT NOT NULL,
  "status" "ExpenseStatus" NOT NULL DEFAULT 'SUBMITTED',
  "reviewerUserId" TEXT,
  "decisionNote" TEXT,
  "decidedAt" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ExpenseClaim_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CompanyAsset_organizationId_assetTag_key" ON "CompanyAsset"("organizationId", "assetTag");
CREATE INDEX "CompanyAsset_organizationId_status_employeeId_idx" ON "CompanyAsset"("organizationId", "status", "employeeId");
CREATE INDEX "ExpenseClaim_organizationId_status_createdAt_idx" ON "ExpenseClaim"("organizationId", "status", "createdAt");
CREATE INDEX "ExpenseClaim_organizationId_employeeId_createdAt_idx" ON "ExpenseClaim"("organizationId", "employeeId", "createdAt");
ALTER TABLE "CompanyAsset" ADD CONSTRAINT "CompanyAsset_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompanyAsset" ADD CONSTRAINT "CompanyAsset_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ExpenseClaim" ADD CONSTRAINT "ExpenseClaim_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExpenseClaim" ADD CONSTRAINT "ExpenseClaim_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
