CREATE TYPE "GoalStatus_new" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'AT_RISK', 'COMPLETED', 'CANCELED');

ALTER TABLE "PerformanceGoal" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "PerformanceGoal"
ALTER COLUMN "status" TYPE "GoalStatus_new"
USING (
  CASE
    WHEN "status"::text = 'CANCELED' THEN 'CANCELED'
    WHEN "progress" >= 100 THEN 'COMPLETED'
    WHEN "targetDate" < CURRENT_DATE THEN 'AT_RISK'
    WHEN "progress" <= 0 THEN 'NOT_STARTED'
    ELSE 'IN_PROGRESS'
  END
)::"GoalStatus_new";

DROP TYPE "GoalStatus";
ALTER TYPE "GoalStatus_new" RENAME TO "GoalStatus";

ALTER TABLE "PerformanceGoal" ALTER COLUMN "status" SET DEFAULT 'NOT_STARTED';
