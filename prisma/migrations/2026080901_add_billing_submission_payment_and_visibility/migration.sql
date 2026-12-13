ALTER TABLE "BillingSubmission"
  ADD COLUMN IF NOT EXISTS "isPaid" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "paidByUserId" TEXT,
  ADD COLUMN IF NOT EXISTS "hiddenFromOwner" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "hiddenFromOwnerAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "hiddenFromEmployee" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "hiddenFromEmployeeAt" TIMESTAMP(3);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'BillingSubmission_paidByUserId_fkey'
  ) THEN
    ALTER TABLE "BillingSubmission"
      ADD CONSTRAINT "BillingSubmission_paidByUserId_fkey"
      FOREIGN KEY ("paidByUserId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "BillingSubmission_isPaid_transactionDate_idx"
  ON "BillingSubmission" ("isPaid", "transactionDate");

CREATE INDEX IF NOT EXISTS "BillingSubmission_hiddenFromOwner_transactionDate_idx"
  ON "BillingSubmission" ("hiddenFromOwner", "transactionDate");

CREATE INDEX IF NOT EXISTS "BillingSubmission_hiddenFromEmployee_createdAt_idx"
  ON "BillingSubmission" ("hiddenFromEmployee", "createdAt");
