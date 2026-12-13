DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'BillingSubmissionType') THEN
    CREATE TYPE "BillingSubmissionType" AS ENUM ('REIMBURSEMENT', 'ADD_ON');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'BillingBrand') THEN
    CREATE TYPE "BillingBrand" AS ENUM (
      'THEPHOTOWORKS',
      'PHOTOHOMESTUDIO',
      'BLISS_BY_PUY',
      'JENGKAR_VISUAL',
      'JENGKAR_MEDIA',
      'WAJU_ATTIRE',
      'RUMAH_DAMPIT'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AddonWorkType') THEN
    CREATE TYPE "AddonWorkType" AS ENUM (
      'TAKE_CONTENT',
      'EDIT_CONTENT',
      'TALENT_CONTENT',
      'ASSIST_MAKEUP_WEDDING',
      'ASSIST_MAKEUP_OTHER',
      'MAKEUP_BY_TEAM',
      'PHOTO_TPW',
      'PHOTO_PHS',
      'PHOTO_JV'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TelegramDeliveryStatus') THEN
    CREATE TYPE "TelegramDeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "BillingSubmission" (
  "id" TEXT NOT NULL,
  "submissionKey" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "billingType" "BillingSubmissionType" NOT NULL,
  "transactionDate" DATE NOT NULL,
  "reimbursementAmount" INTEGER,
  "addonWorkType" "AddonWorkType",
  "addonQuantity" INTEGER,
  "addonUnitRate" INTEGER,
  "addonTotal" INTEGER,
  "brand" "BillingBrand" NOT NULL,
  "description" TEXT NOT NULL,
  "telegramStatus" "TelegramDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "telegramSentAt" TIMESTAMP(3),
  "telegramError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingSubmission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BillingSubmission_submissionKey_key"
  ON "BillingSubmission" ("submissionKey");

CREATE INDEX IF NOT EXISTS "BillingSubmission_userId_createdAt_idx"
  ON "BillingSubmission" ("userId", "createdAt");

CREATE INDEX IF NOT EXISTS "BillingSubmission_billingType_transactionDate_idx"
  ON "BillingSubmission" ("billingType", "transactionDate");

CREATE INDEX IF NOT EXISTS "BillingSubmission_brand_transactionDate_idx"
  ON "BillingSubmission" ("brand", "transactionDate");

CREATE INDEX IF NOT EXISTS "BillingSubmission_telegramStatus_createdAt_idx"
  ON "BillingSubmission" ("telegramStatus", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'BillingSubmission_userId_fkey'
  ) THEN
    ALTER TABLE "BillingSubmission"
      ADD CONSTRAINT "BillingSubmission_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
