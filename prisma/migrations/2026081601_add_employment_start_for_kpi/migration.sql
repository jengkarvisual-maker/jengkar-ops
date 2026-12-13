ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "employmentStartDate" DATE;

CREATE INDEX IF NOT EXISTS "User_employmentStartDate_idx" ON "User"("employmentStartDate");

UPDATE "User"
SET "employmentStartDate" = DATE '2026-08-01'
WHERE "email" IN ('opang@rumahjengkar.com', 'nandha@rumahjengkar.com')
  AND ("employmentStartDate" IS NULL OR "employmentStartDate" < DATE '2026-08-01');

WITH target_users AS (
  SELECT "id"
  FROM "User"
  WHERE "email" IN ('opang@rumahjengkar.com', 'nandha@rumahjengkar.com')
),
deleted_monthlies AS (
  DELETE FROM "KpiMonthly"
  WHERE "userId" IN (SELECT "id" FROM target_users)
    AND (
      "year" < 2026
      OR ("year" = 2026 AND "month" < 8)
    )
  RETURNING "userId", "year"
),
affected_years AS (
  SELECT DISTINCT "userId", "year" FROM deleted_monthlies
)
UPDATE "KpiYearly" yearly
SET "avgScore" = COALESCE((
    SELECT AVG(monthly."totalScore")
    FROM "KpiMonthly" monthly
    WHERE monthly."userId" = yearly."userId"
      AND monthly."year" = yearly."year"
  ), 0),
  "updatedAt" = NOW()
FROM affected_years affected
WHERE yearly."userId" = affected."userId"
  AND yearly."year" = affected."year";
