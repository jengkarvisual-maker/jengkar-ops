DO $$
BEGIN
  CREATE TYPE "SalesMarketingPermissionRole" AS ENUM ('SALES_MARKETING_ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "SalesMarketingReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'REVIEWED', 'REVISION_REQUESTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "MarketingActivityType" AS ENUM ('CONTENT_POSTING', 'CONTENT_REVISI', 'DM_OUTREACH', 'BROADCAST', 'FOLLOW_UP', 'MEETING', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "MarketingActivityResult" AS ENUM ('DRAFT', 'DONE', 'NEED_FOLLOW_UP', 'NO_RESPONSE', 'CONVERTED_TO_PROSPECT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "ProspectCategory" AS ENUM ('WARM_LEAD', 'COLD_LEAD', 'REPEAT_CLIENT', 'PARTNER', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "CommunicationChannel" AS ENUM ('WHATSAPP', 'INSTAGRAM', 'TELEGRAM', 'EMAIL', 'PHONE', 'OFFLINE', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "ProspectStatus" AS ENUM ('NEW', 'CONTACTED', 'FOLLOW_UP', 'OFFER_SENT', 'WON', 'LOST', 'INACTIVE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "SalesActivityType" AS ENUM ('PROSPECTING', 'FOLLOW_UP', 'MEETING', 'OFFER', 'DP', 'PELUNASAN', 'CLOSING', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "SalesTransactionStatus" AS ENUM ('DRAFT', 'WAITING_DP', 'DP_RECEIVED', 'WAITING_FULL_PAYMENT', 'PAID', 'CANCELED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SalesMarketingPermission" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" "SalesMarketingPermissionRole" NOT NULL DEFAULT 'SALES_MARKETING_ADMIN',
  "grantedByUserId" TEXT,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SalesMarketingPermission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SalesMarketingProspect" (
  "id" TEXT NOT NULL,
  "ownerUserId" TEXT NOT NULL,
  "createdByUserId" TEXT NOT NULL,
  "clientName" TEXT NOT NULL,
  "companyName" TEXT,
  "category" "ProspectCategory" NOT NULL,
  "offeredBrand" "BillingBrand",
  "contactPerson" TEXT,
  "contactChannel" "CommunicationChannel" NOT NULL,
  "contactValue" TEXT,
  "firstContactedAt" DATE,
  "nextFollowUpAt" DATE,
  "status" "ProspectStatus" NOT NULL DEFAULT 'NEW',
  "estimatedProjectValue" INTEGER NOT NULL DEFAULT 0,
  "notes" TEXT,
  "evidenceUrl" TEXT,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SalesMarketingProspect_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SalesMarketingActivity" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdByUserId" TEXT NOT NULL,
  "prospectId" TEXT,
  "activityDate" DATE NOT NULL,
  "activityTime" VARCHAR(5),
  "brand" "BillingBrand" NOT NULL,
  "activityType" "MarketingActivityType" NOT NULL,
  "activityCount" INTEGER NOT NULL DEFAULT 1,
  "responseCount" INTEGER NOT NULL DEFAULT 0,
  "prospectCount" INTEGER NOT NULL DEFAULT 0,
  "result" "MarketingActivityResult" NOT NULL,
  "description" TEXT NOT NULL,
  "evidenceUrl" TEXT,
  "reportStatus" "SalesMarketingReportStatus" NOT NULL DEFAULT 'DRAFT',
  "reviewedByUserId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "ownerNote" TEXT,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SalesMarketingActivity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SalesMarketingTransaction" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdByUserId" TEXT NOT NULL,
  "prospectId" TEXT,
  "transactionDate" DATE NOT NULL,
  "clientName" TEXT NOT NULL,
  "companyName" TEXT,
  "projectName" TEXT NOT NULL,
  "brand" "BillingBrand" NOT NULL,
  "activityType" "SalesActivityType" NOT NULL,
  "documentNumber" TEXT,
  "totalProjectValue" INTEGER NOT NULL DEFAULT 0,
  "amount" INTEGER NOT NULL DEFAULT 0,
  "paymentMethod" TEXT,
  "status" "SalesTransactionStatus" NOT NULL,
  "note" TEXT,
  "evidenceUrl" TEXT,
  "reportStatus" "SalesMarketingReportStatus" NOT NULL DEFAULT 'DRAFT',
  "reviewedByUserId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "ownerNote" TEXT,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SalesMarketingTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SalesMarketingAuditLog" (
  "id" TEXT NOT NULL,
  "actorUserId" TEXT,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalesMarketingAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SalesMarketingPermission_userId_key" ON "SalesMarketingPermission"("userId");
CREATE INDEX IF NOT EXISTS "SalesMarketingPermission_role_revokedAt_idx" ON "SalesMarketingPermission"("role", "revokedAt");
CREATE INDEX IF NOT EXISTS "SalesMarketingPermission_grantedByUserId_idx" ON "SalesMarketingPermission"("grantedByUserId");
CREATE INDEX IF NOT EXISTS "SalesMarketingProspect_ownerUserId_status_nextFollowUpAt_idx" ON "SalesMarketingProspect"("ownerUserId", "status", "nextFollowUpAt");
CREATE INDEX IF NOT EXISTS "SalesMarketingProspect_createdByUserId_createdAt_idx" ON "SalesMarketingProspect"("createdByUserId", "createdAt");
CREATE INDEX IF NOT EXISTS "SalesMarketingProspect_offeredBrand_createdAt_idx" ON "SalesMarketingProspect"("offeredBrand", "createdAt");
CREATE INDEX IF NOT EXISTS "SalesMarketingProspect_deletedAt_idx" ON "SalesMarketingProspect"("deletedAt");
CREATE INDEX IF NOT EXISTS "SalesMarketingActivity_userId_activityDate_idx" ON "SalesMarketingActivity"("userId", "activityDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingActivity_brand_activityDate_idx" ON "SalesMarketingActivity"("brand", "activityDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingActivity_reportStatus_activityDate_idx" ON "SalesMarketingActivity"("reportStatus", "activityDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingActivity_prospectId_idx" ON "SalesMarketingActivity"("prospectId");
CREATE INDEX IF NOT EXISTS "SalesMarketingActivity_deletedAt_idx" ON "SalesMarketingActivity"("deletedAt");
CREATE INDEX IF NOT EXISTS "SalesMarketingTransaction_userId_transactionDate_idx" ON "SalesMarketingTransaction"("userId", "transactionDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingTransaction_brand_transactionDate_idx" ON "SalesMarketingTransaction"("brand", "transactionDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingTransaction_status_transactionDate_idx" ON "SalesMarketingTransaction"("status", "transactionDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingTransaction_reportStatus_transactionDate_idx" ON "SalesMarketingTransaction"("reportStatus", "transactionDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingTransaction_prospectId_idx" ON "SalesMarketingTransaction"("prospectId");
CREATE INDEX IF NOT EXISTS "SalesMarketingTransaction_deletedAt_idx" ON "SalesMarketingTransaction"("deletedAt");
CREATE INDEX IF NOT EXISTS "SalesMarketingAuditLog_targetType_targetId_createdAt_idx" ON "SalesMarketingAuditLog"("targetType", "targetId", "createdAt");
CREATE INDEX IF NOT EXISTS "SalesMarketingAuditLog_actorUserId_createdAt_idx" ON "SalesMarketingAuditLog"("actorUserId", "createdAt");
CREATE INDEX IF NOT EXISTS "SalesMarketingAuditLog_action_createdAt_idx" ON "SalesMarketingAuditLog"("action", "createdAt");

DO $$
BEGIN
  ALTER TABLE "SalesMarketingPermission" ADD CONSTRAINT "SalesMarketingPermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingPermission" ADD CONSTRAINT "SalesMarketingPermission_grantedByUserId_fkey" FOREIGN KEY ("grantedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingProspect" ADD CONSTRAINT "SalesMarketingProspect_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingProspect" ADD CONSTRAINT "SalesMarketingProspect_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingActivity" ADD CONSTRAINT "SalesMarketingActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingActivity" ADD CONSTRAINT "SalesMarketingActivity_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingActivity" ADD CONSTRAINT "SalesMarketingActivity_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "SalesMarketingProspect"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingActivity" ADD CONSTRAINT "SalesMarketingActivity_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingTransaction" ADD CONSTRAINT "SalesMarketingTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingTransaction" ADD CONSTRAINT "SalesMarketingTransaction_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingTransaction" ADD CONSTRAINT "SalesMarketingTransaction_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "SalesMarketingProspect"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingTransaction" ADD CONSTRAINT "SalesMarketingTransaction_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "SalesMarketingAuditLog" ADD CONSTRAINT "SalesMarketingAuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
