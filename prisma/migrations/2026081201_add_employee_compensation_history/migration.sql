CREATE TYPE "PayScheme" AS ENUM ('MONTHLY', 'DAILY');

CREATE TABLE "EmployeeCompensation" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "payScheme" "PayScheme" NOT NULL,
  "monthlySalary" INTEGER,
  "dailyRate" INTEGER,
  "effectiveFrom" DATE NOT NULL,
  "effectiveUntil" DATE,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "EmployeeCompensation_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Attendance"
  ADD COLUMN "attendancePayValue" INTEGER,
  ADD COLUMN "attendancePayValueUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "attendancePayValueUpdatedByUserId" TEXT;

ALTER TABLE "EmployeeCompensation"
  ADD CONSTRAINT "EmployeeCompensation_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EmployeeCompensation"
  ADD CONSTRAINT "EmployeeCompensation_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Attendance"
  ADD CONSTRAINT "Attendance_attendancePayValueUpdatedByUserId_fkey"
  FOREIGN KEY ("attendancePayValueUpdatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "EmployeeCompensation_userId_effectiveFrom_idx"
  ON "EmployeeCompensation"("userId", "effectiveFrom");

CREATE INDEX "EmployeeCompensation_userId_effectiveUntil_idx"
  ON "EmployeeCompensation"("userId", "effectiveUntil");

CREATE INDEX "EmployeeCompensation_payScheme_effectiveFrom_idx"
  ON "EmployeeCompensation"("payScheme", "effectiveFrom");

CREATE INDEX "Attendance_userId_date_attendancePayValue_idx"
  ON "Attendance"("userId", "date", "attendancePayValue");

INSERT INTO "EmployeeCompensation" (
  "id",
  "userId",
  "payScheme",
  "monthlySalary",
  "dailyRate",
  "effectiveFrom",
  "effectiveUntil",
  "createdByUserId",
  "createdAt",
  "updatedAt"
)
SELECT
  concat('cmp_', md5(random()::text || clock_timestamp()::text || "id")),
  "id",
  'MONTHLY'::"PayScheme",
  0,
  NULL,
  COALESCE("createdAt"::date, CURRENT_DATE),
  NULL,
  NULL,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "User"
WHERE "role" = 'KARYAWAN'
  AND NOT EXISTS (
    SELECT 1
    FROM "EmployeeCompensation"
    WHERE "EmployeeCompensation"."userId" = "User"."id"
  );
