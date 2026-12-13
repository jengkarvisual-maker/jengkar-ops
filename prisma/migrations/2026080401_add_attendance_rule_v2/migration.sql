DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AttendanceRuleVersion') THEN
    CREATE TYPE "AttendanceRuleVersion" AS ENUM ('LEGACY', 'V2');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AttendanceArrivalStatus') THEN
    CREATE TYPE "AttendanceArrivalStatus" AS ENUM (
      'DATANG_LEBIH_AWAL',
      'TEPAT_WAKTU',
      'TERLAMBAT',
      'WAKTU_CHECKIN_TIDAK_NORMAL'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AttendanceDepartureStatus') THEN
    CREATE TYPE "AttendanceDepartureStatus" AS ENUM (
      'PULANG_LEBIH_AWAL',
      'TEPAT_WAKTU',
      'KANDIDAT_LEMBUR_SORE',
      'BELUM_CHECKOUT'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AttendanceOvertimeStatus') THEN
    CREATE TYPE "AttendanceOvertimeStatus" AS ENUM (
      'NONE',
      'CALCULATED',
      'PENDING_REVIEW',
      'MISSING_CHECKOUT',
      'CORRECTION_REQUESTED',
      'APPROVED',
      'PARTIALLY_APPROVED',
      'REJECTED',
      'AUTO_CLOSED'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AttendanceRequestStatus') THEN
    CREATE TYPE "AttendanceRequestStatus" AS ENUM (
      'PENDING_REVIEW',
      'APPROVED',
      'PARTIALLY_APPROVED',
      'REJECTED',
      'AUTO_CLOSED'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AttendanceAuditSource') THEN
    CREATE TYPE "AttendanceAuditSource" AS ENUM ('SYSTEM', 'EMPLOYEE', 'OWNER', 'ADMIN');
  END IF;
END $$;

ALTER TABLE "Attendance"
  ADD COLUMN IF NOT EXISTS "arrivalStatus" "AttendanceArrivalStatus",
  ADD COLUMN IF NOT EXISTS "departureStatus" "AttendanceDepartureStatus",
  ADD COLUMN IF NOT EXISTS "overtimeRuleVersion" "AttendanceRuleVersion",
  ADD COLUMN IF NOT EXISTS "overtimeMorningCalculatedMinutes" INTEGER,
  ADD COLUMN IF NOT EXISTS "overtimeEveningCalculatedMinutes" INTEGER,
  ADD COLUMN IF NOT EXISTS "overtimeCalculatedMinutes" INTEGER,
  ADD COLUMN IF NOT EXISTS "overtimeApprovedMinutes" INTEGER,
  ADD COLUMN IF NOT EXISTS "overtimeStatus" "AttendanceOvertimeStatus",
  ADD COLUMN IF NOT EXISTS "systemClosedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "administrativeCheckOutAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "overtimeReviewedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "overtimeReviewedByUserId" TEXT,
  ADD COLUMN IF NOT EXISTS "overtimeReviewerNote" TEXT;

CREATE TABLE IF NOT EXISTS "AttendanceCorrectionRequest" (
  "id" TEXT NOT NULL,
  "attendanceId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "requestedCheckoutAt" TIMESTAMP(3) NOT NULL,
  "approvedCheckoutAt" TIMESTAMP(3),
  "requestedMinutes" INTEGER,
  "approvedMinutes" INTEGER,
  "calculatedMinutes" INTEGER,
  "reason" TEXT NOT NULL,
  "workDescription" TEXT,
  "additionalNote" TEXT,
  "status" "AttendanceRequestStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "reviewedByUserId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewerNote" TEXT,
  "closedBySystemAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AttendanceCorrectionRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AttendanceAuditLog" (
  "id" TEXT NOT NULL,
  "attendanceId" TEXT NOT NULL,
  "actorUserId" TEXT,
  "actorRole" "UserRole",
  "source" "AttendanceAuditSource" NOT NULL,
  "action" TEXT NOT NULL,
  "reason" TEXT,
  "beforePayload" JSONB,
  "afterPayload" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AttendanceAuditLog_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'Attendance_overtimeReviewedByUserId_fkey'
  ) THEN
    ALTER TABLE "Attendance"
      ADD CONSTRAINT "Attendance_overtimeReviewedByUserId_fkey"
      FOREIGN KEY ("overtimeReviewedByUserId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'AttendanceCorrectionRequest_attendanceId_fkey'
  ) THEN
    ALTER TABLE "AttendanceCorrectionRequest"
      ADD CONSTRAINT "AttendanceCorrectionRequest_attendanceId_fkey"
      FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'AttendanceCorrectionRequest_employeeId_fkey'
  ) THEN
    ALTER TABLE "AttendanceCorrectionRequest"
      ADD CONSTRAINT "AttendanceCorrectionRequest_employeeId_fkey"
      FOREIGN KEY ("employeeId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'AttendanceCorrectionRequest_reviewedByUserId_fkey'
  ) THEN
    ALTER TABLE "AttendanceCorrectionRequest"
      ADD CONSTRAINT "AttendanceCorrectionRequest_reviewedByUserId_fkey"
      FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'AttendanceAuditLog_attendanceId_fkey'
  ) THEN
    ALTER TABLE "AttendanceAuditLog"
      ADD CONSTRAINT "AttendanceAuditLog_attendanceId_fkey"
      FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'AttendanceAuditLog_actorUserId_fkey'
  ) THEN
    ALTER TABLE "AttendanceAuditLog"
      ADD CONSTRAINT "AttendanceAuditLog_actorUserId_fkey"
      FOREIGN KEY ("actorUserId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Attendance_date_overtimeStatus_idx"
  ON "Attendance" ("date", "overtimeStatus");

CREATE INDEX IF NOT EXISTS "Attendance_userId_overtimeStatus_idx"
  ON "Attendance" ("userId", "overtimeStatus");

CREATE INDEX IF NOT EXISTS "Attendance_systemClosedAt_idx"
  ON "Attendance" ("systemClosedAt");

CREATE INDEX IF NOT EXISTS "AttendanceCorrectionRequest_attendanceId_status_idx"
  ON "AttendanceCorrectionRequest" ("attendanceId", "status");

CREATE INDEX IF NOT EXISTS "AttendanceCorrectionRequest_employeeId_status_idx"
  ON "AttendanceCorrectionRequest" ("employeeId", "status");

CREATE INDEX IF NOT EXISTS "AttendanceCorrectionRequest_createdAt_idx"
  ON "AttendanceCorrectionRequest" ("createdAt");

CREATE INDEX IF NOT EXISTS "AttendanceAuditLog_attendanceId_createdAt_idx"
  ON "AttendanceAuditLog" ("attendanceId", "createdAt");

CREATE INDEX IF NOT EXISTS "AttendanceAuditLog_actorUserId_createdAt_idx"
  ON "AttendanceAuditLog" ("actorUserId", "createdAt");

CREATE INDEX IF NOT EXISTS "AttendanceAuditLog_source_createdAt_idx"
  ON "AttendanceAuditLog" ("source", "createdAt");
