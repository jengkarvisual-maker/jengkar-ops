DO $$ BEGIN
  CREATE TYPE "PaymentReceiptStatus" AS ENUM ('PAID', 'VOID');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "PaymentReceiptItemType" AS ENUM ('REIMBURSEMENT', 'ADD_ON', 'OVERTIME');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "PaymentReceipt" (
  "id" TEXT NOT NULL,
  "receiptNumber" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "employeeSnapshot" JSONB NOT NULL,
  "periodStart" DATE NOT NULL,
  "periodEnd" DATE NOT NULL,
  "transferDate" DATE NOT NULL,
  "paymentMethod" TEXT NOT NULL,
  "referenceNumber" TEXT,
  "note" TEXT,
  "reimbursementSubtotal" INTEGER NOT NULL DEFAULT 0,
  "addonSubtotal" INTEGER NOT NULL DEFAULT 0,
  "overtimeApprovedMinutes" INTEGER NOT NULL DEFAULT 0,
  "overtimeHourlyRate" INTEGER NOT NULL DEFAULT 10500,
  "overtimeSubtotal" INTEGER NOT NULL DEFAULT 0,
  "totalTransfer" INTEGER NOT NULL DEFAULT 0,
  "status" "PaymentReceiptStatus" NOT NULL DEFAULT 'PAID',
  "confirmedByUserId" TEXT NOT NULL,
  "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voidedByUserId" TEXT,
  "voidedAt" TIMESTAMP(3),
  "voidReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentReceipt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PaymentReceiptItem" (
  "id" TEXT NOT NULL,
  "receiptId" TEXT NOT NULL,
  "itemType" "PaymentReceiptItemType" NOT NULL,
  "billingSubmissionId" TEXT,
  "attendanceId" TEXT,
  "itemDate" DATE NOT NULL,
  "title" TEXT NOT NULL,
  "brand" TEXT,
  "description" TEXT,
  "quantity" INTEGER,
  "unitRate" INTEGER,
  "amount" INTEGER NOT NULL DEFAULT 0,
  "overtimeMinutes" INTEGER,
  "snapshot" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentReceiptItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PaymentReceipt_receiptNumber_key" ON "PaymentReceipt"("receiptNumber");
CREATE INDEX IF NOT EXISTS "PaymentReceipt_employeeId_periodStart_periodEnd_idx" ON "PaymentReceipt"("employeeId", "periodStart", "periodEnd");
CREATE INDEX IF NOT EXISTS "PaymentReceipt_status_transferDate_idx" ON "PaymentReceipt"("status", "transferDate");
CREATE INDEX IF NOT EXISTS "PaymentReceipt_confirmedAt_idx" ON "PaymentReceipt"("confirmedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentReceiptItem_billingSubmissionId_key" ON "PaymentReceiptItem"("billingSubmissionId");
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentReceiptItem_attendanceId_key" ON "PaymentReceiptItem"("attendanceId");
CREATE INDEX IF NOT EXISTS "PaymentReceiptItem_receiptId_itemType_idx" ON "PaymentReceiptItem"("receiptId", "itemType");
CREATE INDEX IF NOT EXISTS "PaymentReceiptItem_itemDate_idx" ON "PaymentReceiptItem"("itemDate");

DO $$ BEGIN
  ALTER TABLE "PaymentReceipt"
    ADD CONSTRAINT "PaymentReceipt_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "PaymentReceipt"
    ADD CONSTRAINT "PaymentReceipt_confirmedByUserId_fkey"
    FOREIGN KEY ("confirmedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "PaymentReceipt"
    ADD CONSTRAINT "PaymentReceipt_voidedByUserId_fkey"
    FOREIGN KEY ("voidedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "PaymentReceiptItem"
    ADD CONSTRAINT "PaymentReceiptItem_receiptId_fkey"
    FOREIGN KEY ("receiptId") REFERENCES "PaymentReceipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "PaymentReceiptItem"
    ADD CONSTRAINT "PaymentReceiptItem_billingSubmissionId_fkey"
    FOREIGN KEY ("billingSubmissionId") REFERENCES "BillingSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "PaymentReceiptItem"
    ADD CONSTRAINT "PaymentReceiptItem_attendanceId_fkey"
    FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
