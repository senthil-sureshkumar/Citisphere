CREATE TYPE "GoalSource" AS ENUM ('PERSONAL', 'ASSIGNED');

ALTER TABLE "PerformanceGoal"
ADD COLUMN "successCriteria" TEXT,
ADD COLUMN "source" "GoalSource" NOT NULL DEFAULT 'ASSIGNED';
