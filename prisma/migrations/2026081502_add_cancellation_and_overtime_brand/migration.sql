DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'BillingSubmissionStatus') THEN
    CREATE TYPE "BillingSubmissionStatus" AS ENUM ('ACTIVE', 'CANCELED');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CancellationReason') THEN
    CREATE TYPE "CancellationReason" AS ENUM ('DUPLICATE', 'WRONG_INPUT', 'INVALID_DATA', 'OTHER');
  END IF;
END $$;

ALTER TYPE "AttendanceOvertimeStatus" ADD VALUE IF NOT EXISTS 'CANCELED';
ALTER TYPE "BillingBrand" ADD VALUE IF NOT EXISTS 'RUMAH_JENGKAR_INTERNAL';
ALTER TYPE "BillingBrand" ADD VALUE IF NOT EXISTS 'LINTAS_BRAND';

ALTER TABLE "BillingSubmission"
  ADD COLUMN IF NOT EXISTS "status" "BillingSubmissionStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "canceledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "canceledByUserId" TEXT,
  ADD COLUMN IF NOT EXISTS "cancellationReason" "CancellationReason",
  ADD COLUMN IF NOT EXISTS "cancellationNote" TEXT,
  ADD COLUMN IF NOT EXISTS "duplicateOfSubmissionId" TEXT,
  ADD COLUMN IF NOT EXISTS "cancellationTelegramStatus" "TelegramDeliveryStatus",
  ADD COLUMN IF NOT EXISTS "cancellationTelegramSentAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancellationTelegramError" TEXT;

ALTER TABLE "Attendance"
  ADD COLUMN IF NOT EXISTS "overtimeWorkBrand" "BillingBrand",
  ADD COLUMN IF NOT EXISTS "overtimeWorkDescription" TEXT,
  ADD COLUMN IF NOT EXISTS "overtimeCanceledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "overtimeCanceledByUserId" TEXT,
  ADD COLUMN IF NOT EXISTS "overtimeCancellationReason" "CancellationReason",
  ADD COLUMN IF NOT EXISTS "overtimeCancellationNote" TEXT,
  ADD COLUMN IF NOT EXISTS "duplicateOfAttendanceId" TEXT;

CREATE TABLE IF NOT EXISTS "BillingSubmissionAuditLog" (
  "id" TEXT NOT NULL,
  "billingSubmissionId" TEXT NOT NULL,
  "actorUserId" TEXT,
  "actorRole" "UserRole",
  "action" TEXT NOT NULL,
  "reason" TEXT,
  "beforePayload" JSONB,
  "afterPayload" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingSubmissionAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "OvertimeBrandAllocation" (
  "id" TEXT NOT NULL,
  "attendanceId" TEXT NOT NULL,
  "brand" "BillingBrand" NOT NULL,
  "minutes" INTEGER NOT NULL,
  "amount" INTEGER NOT NULL DEFAULT 0,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OvertimeBrandAllocation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "BillingSubmission_status_transactionDate_idx" ON "BillingSubmission"("status", "transactionDate");
CREATE INDEX IF NOT EXISTS "BillingSubmission_canceledAt_idx" ON "BillingSubmission"("canceledAt");
CREATE INDEX IF NOT EXISTS "Attendance_overtimeWorkBrand_date_idx" ON "Attendance"("overtimeWorkBrand", "date");
CREATE INDEX IF NOT EXISTS "Attendance_overtimeCanceledAt_idx" ON "Attendance"("overtimeCanceledAt");
CREATE INDEX IF NOT EXISTS "BillingSubmissionAuditLog_billingSubmissionId_createdAt_idx" ON "BillingSubmissionAuditLog"("billingSubmissionId", "createdAt");
CREATE INDEX IF NOT EXISTS "BillingSubmissionAuditLog_actorUserId_createdAt_idx" ON "BillingSubmissionAuditLog"("actorUserId", "createdAt");
CREATE INDEX IF NOT EXISTS "BillingSubmissionAuditLog_action_createdAt_idx" ON "BillingSubmissionAuditLog"("action", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "OvertimeBrandAllocation_attendanceId_brand_key" ON "OvertimeBrandAllocation"("attendanceId", "brand");
CREATE INDEX IF NOT EXISTS "OvertimeBrandAllocation_brand_idx" ON "OvertimeBrandAllocation"("brand");
CREATE INDEX IF NOT EXISTS "OvertimeBrandAllocation_attendanceId_idx" ON "OvertimeBrandAllocation"("attendanceId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'BillingSubmission_canceledByUserId_fkey'
  ) THEN
    ALTER TABLE "BillingSubmission"
      ADD CONSTRAINT "BillingSubmission_canceledByUserId_fkey"
      FOREIGN KEY ("canceledByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'BillingSubmissionAuditLog_billingSubmissionId_fkey'
  ) THEN
    ALTER TABLE "BillingSubmissionAuditLog"
      ADD CONSTRAINT "BillingSubmissionAuditLog_billingSubmissionId_fkey"
      FOREIGN KEY ("billingSubmissionId") REFERENCES "BillingSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'BillingSubmissionAuditLog_actorUserId_fkey'
  ) THEN
    ALTER TABLE "BillingSubmissionAuditLog"
      ADD CONSTRAINT "BillingSubmissionAuditLog_actorUserId_fkey"
      FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Attendance_overtimeCanceledByUserId_fkey'
  ) THEN
    ALTER TABLE "Attendance"
      ADD CONSTRAINT "Attendance_overtimeCanceledByUserId_fkey"
      FOREIGN KEY ("overtimeCanceledByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'OvertimeBrandAllocation_attendanceId_fkey'
  ) THEN
    ALTER TABLE "OvertimeBrandAllocation"
      ADD CONSTRAINT "OvertimeBrandAllocation_attendanceId_fkey"
      FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
