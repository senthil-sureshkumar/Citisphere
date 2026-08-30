-- Employee lifecycle, attendance, document metadata, and reliable email delivery.
CREATE TYPE "AttendanceStatus" AS ENUM ('CHECKED_IN', 'COMPLETED', 'ADJUSTED');
CREATE TYPE "DocumentCategory" AS ENUM ('CONTRACT', 'IDENTITY', 'PAYROLL', 'POLICY', 'OTHER');
CREATE TYPE "LifecycleType" AS ENUM ('ONBOARDING', 'OFFBOARDING');
CREATE TYPE "LifecycleStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETE', 'CANCELED');
CREATE TYPE "TaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'COMPLETE', 'BLOCKED');
CREATE TYPE "EmailStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED');

CREATE TABLE "AttendanceEntry" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "workDate" DATE NOT NULL,
  "checkInAt" TIMESTAMP(3) NOT NULL,
  "checkOutAt" TIMESTAMP(3),
  "status" "AttendanceStatus" NOT NULL DEFAULT 'CHECKED_IN',
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AttendanceEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmployeeDocument" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "category" "DocumentCategory" NOT NULL,
  "title" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeeDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LifecyclePlan" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "type" "LifecycleType" NOT NULL,
  "status" "LifecycleStatus" NOT NULL DEFAULT 'NOT_STARTED',
  "targetDate" DATE NOT NULL,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LifecyclePlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LifecycleTask" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
  "dueAt" DATE,
  "assigneeUserId" TEXT,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LifecycleTask_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmailOutbox" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "template" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" "EmailStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmailOutbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AttendanceEntry_organizationId_employeeId_workDate_key" ON "AttendanceEntry"("organizationId", "employeeId", "workDate");
CREATE INDEX "AttendanceEntry_organizationId_workDate_status_idx" ON "AttendanceEntry"("organizationId", "workDate", "status");
CREATE INDEX "EmployeeDocument_organizationId_employeeId_category_idx" ON "EmployeeDocument"("organizationId", "employeeId", "category");
CREATE INDEX "LifecyclePlan_organizationId_type_status_targetDate_idx" ON "LifecyclePlan"("organizationId", "type", "status", "targetDate");
CREATE INDEX "LifecyclePlan_organizationId_employeeId_idx" ON "LifecyclePlan"("organizationId", "employeeId");
CREATE INDEX "LifecycleTask_organizationId_planId_status_idx" ON "LifecycleTask"("organizationId", "planId", "status");
CREATE INDEX "LifecycleTask_organizationId_assigneeUserId_status_idx" ON "LifecycleTask"("organizationId", "assigneeUserId", "status");
CREATE INDEX "EmailOutbox_status_createdAt_idx" ON "EmailOutbox"("status", "createdAt");
CREATE INDEX "EmailOutbox_organizationId_recipient_idx" ON "EmailOutbox"("organizationId", "recipient");

ALTER TABLE "AttendanceEntry" ADD CONSTRAINT "AttendanceEntry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AttendanceEntry" ADD CONSTRAINT "AttendanceEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeDocument" ADD CONSTRAINT "EmployeeDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeDocument" ADD CONSTRAINT "EmployeeDocument_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LifecyclePlan" ADD CONSTRAINT "LifecyclePlan_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LifecyclePlan" ADD CONSTRAINT "LifecyclePlan_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LifecycleTask" ADD CONSTRAINT "LifecycleTask_planId_fkey" FOREIGN KEY ("planId") REFERENCES "LifecyclePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LifecycleTask" ADD CONSTRAINT "LifecycleTask_assigneeUserId_fkey" FOREIGN KEY ("assigneeUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EmailOutbox" ADD CONSTRAINT "EmailOutbox_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
