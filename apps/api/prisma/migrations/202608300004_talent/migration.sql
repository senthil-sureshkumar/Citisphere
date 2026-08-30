CREATE TYPE "GoalStatus" AS ENUM ('ACTIVE', 'COMPLETE', 'CANCELED');
CREATE TYPE "ReviewStatus" AS ENUM ('NOT_STARTED', 'SELF_REVIEW', 'MANAGER_REVIEW', 'COMPLETE');
CREATE TYPE "CourseStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "EnrollmentStatus" AS ENUM ('ENROLLED', 'IN_PROGRESS', 'COMPLETE');

CREATE TABLE "PerformanceGoal" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "employeeId" TEXT NOT NULL,
  "title" TEXT NOT NULL, "description" TEXT NOT NULL, "status" "GoalStatus" NOT NULL DEFAULT 'ACTIVE',
  "progress" INTEGER NOT NULL DEFAULT 0, "targetDate" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PerformanceGoal_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PerformanceReview" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "employeeId" TEXT NOT NULL,
  "cycleName" TEXT NOT NULL, "status" "ReviewStatus" NOT NULL DEFAULT 'NOT_STARTED',
  "selfSummary" TEXT, "managerSummary" TEXT, "rating" INTEGER, "dueDate" DATE NOT NULL, "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PerformanceReview_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Course" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "title" TEXT NOT NULL, "description" TEXT NOT NULL,
  "durationMinutes" INTEGER NOT NULL, "status" "CourseStatus" NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CourseEnrollment" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "courseId" TEXT NOT NULL, "employeeId" TEXT NOT NULL,
  "status" "EnrollmentStatus" NOT NULL DEFAULT 'ENROLLED', "progress" INTEGER NOT NULL DEFAULT 0,
  "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "completedAt" TIMESTAMP(3), "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CourseEnrollment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PerformanceGoal_organizationId_employeeId_status_idx" ON "PerformanceGoal"("organizationId", "employeeId", "status");
CREATE INDEX "PerformanceGoal_organizationId_targetDate_idx" ON "PerformanceGoal"("organizationId", "targetDate");
CREATE UNIQUE INDEX "PerformanceReview_organizationId_employeeId_cycleName_key" ON "PerformanceReview"("organizationId", "employeeId", "cycleName");
CREATE INDEX "PerformanceReview_organizationId_status_dueDate_idx" ON "PerformanceReview"("organizationId", "status", "dueDate");
CREATE INDEX "Course_organizationId_status_title_idx" ON "Course"("organizationId", "status", "title");
CREATE UNIQUE INDEX "CourseEnrollment_organizationId_courseId_employeeId_key" ON "CourseEnrollment"("organizationId", "courseId", "employeeId");
CREATE INDEX "CourseEnrollment_organizationId_employeeId_status_idx" ON "CourseEnrollment"("organizationId", "employeeId", "status");
ALTER TABLE "PerformanceGoal" ADD CONSTRAINT "PerformanceGoal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PerformanceGoal" ADD CONSTRAINT "PerformanceGoal_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PerformanceReview" ADD CONSTRAINT "PerformanceReview_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PerformanceReview" ADD CONSTRAINT "PerformanceReview_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Course" ADD CONSTRAINT "Course_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseEnrollment" ADD CONSTRAINT "CourseEnrollment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseEnrollment" ADD CONSTRAINT "CourseEnrollment_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseEnrollment" ADD CONSTRAINT "CourseEnrollment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
