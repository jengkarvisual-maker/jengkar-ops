DO $$
BEGIN
  CREATE TYPE "EmployeePersonalityType" AS ENUM (
    'GENERATOR',
    'MANIFESTOR',
    'MANIFESTING_GENERATOR',
    'PROJECTOR',
    'REFLECTOR'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "employeeQuote" TEXT,
  ADD COLUMN IF NOT EXISTS "employeePersonalityType" "EmployeePersonalityType";

ALTER TABLE "SalesMarketingProspect"
  ADD COLUMN IF NOT EXISTS "evidenceDriveFileId" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceDriveUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceFileName" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceMimeType" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceFileSize" INTEGER,
  ADD COLUMN IF NOT EXISTS "evidenceUploadedAt" TIMESTAMP(3);

ALTER TABLE "SalesMarketingActivity"
  ADD COLUMN IF NOT EXISTS "evidenceDriveFileId" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceDriveUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceFileName" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceMimeType" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceFileSize" INTEGER,
  ADD COLUMN IF NOT EXISTS "evidenceUploadedAt" TIMESTAMP(3);

ALTER TABLE "SalesMarketingTransaction"
  ADD COLUMN IF NOT EXISTS "evidenceDriveFileId" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceDriveUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceFileName" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceMimeType" TEXT,
  ADD COLUMN IF NOT EXISTS "evidenceFileSize" INTEGER,
  ADD COLUMN IF NOT EXISTS "evidenceUploadedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "SalesMarketingProspect_evidenceDriveFileId_idx"
  ON "SalesMarketingProspect"("evidenceDriveFileId");

CREATE INDEX IF NOT EXISTS "SalesMarketingActivity_evidenceDriveFileId_idx"
  ON "SalesMarketingActivity"("evidenceDriveFileId");

CREATE INDEX IF NOT EXISTS "SalesMarketingTransaction_evidenceDriveFileId_idx"
  ON "SalesMarketingTransaction"("evidenceDriveFileId");
