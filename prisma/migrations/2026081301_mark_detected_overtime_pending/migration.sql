UPDATE "Attendance"
SET "overtimeStatus" = 'PENDING_REVIEW'
WHERE "overtimeRuleVersion" = 'V2'
  AND "overtimeStatus" = 'CALCULATED'
  AND "checkOut" IS NOT NULL
  AND COALESCE("overtimeCalculatedMinutes", 0) > 0;
