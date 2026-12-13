DO $$ BEGIN
  CREATE TYPE "SalesMarketingManagerKpiCategory" AS ENUM (
    'INSTAGRAM_POST',
    'THREADS_POST',
    'INSTAGRAM_COMMENT',
    'THREADS_COMMENT',
    'REPLY_COMMENT',
    'INSTAGRAM_STORY_REPOST',
    'APPROACHING',
    'FOLLOW_UP'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "SalesMarketingManagerReportStatus" AS ENUM ('DRAFT', 'COMPLETE', 'NOT_ASSESSED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "SalesMarketingManagerAttachmentKind" AS ENUM ('KPI_EVIDENCE', 'SALES_CONTRACT');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "SalesMarketingManagerAttachmentStatus" AS ENUM ('PENDING', 'UPLOADED', 'FAILED', 'DELETED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "SalesMarketingManagerPaymentStatus" AS ENUM ('BELUM_DP', 'SUDAH_DP', 'LUNAS');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "SalesMarketingManagerAssignment" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "brand" "BillingBrand" NOT NULL,
  "displayName" TEXT NOT NULL,
  "activationDate" DATE,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SalesMarketingManagerAssignment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SalesMarketingManagerDailyReport" (
  "id" TEXT NOT NULL,
  "assignmentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "brand" "BillingBrand" NOT NULL,
  "reportDate" DATE NOT NULL,
  "status" "SalesMarketingManagerReportStatus" NOT NULL DEFAULT 'DRAFT',
  "note" TEXT,
  "scorePercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "achievedCount" INTEGER NOT NULL DEFAULT 0,
  "assessedCategoryCount" INTEGER NOT NULL DEFAULT 8,
  "submittedAt" TIMESTAMP(3),
  "createdByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SalesMarketingManagerDailyReport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SalesMarketingManagerDailyDetail" (
  "id" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "category" "SalesMarketingManagerKpiCategory" NOT NULL,
  "targetCount" INTEGER NOT NULL,
  "actualCount" INTEGER NOT NULL DEFAULT 0,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SalesMarketingManagerDailyDetail_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SalesMarketingManagerAttachment" (
  "id" TEXT NOT NULL,
  "kind" "SalesMarketingManagerAttachmentKind" NOT NULL,
  "status" "SalesMarketingManagerAttachmentStatus" NOT NULL DEFAULT 'PENDING',
  "reportId" TEXT,
  "detailId" TEXT,
  "salesDealId" TEXT,
  "uploaderUserId" TEXT NOT NULL,
  "managerUserId" TEXT NOT NULL,
  "brand" "BillingBrand" NOT NULL,
  "activityDate" DATE NOT NULL,
  "category" "SalesMarketingManagerKpiCategory",
  "driveFileId" TEXT,
  "driveUrl" TEXT,
  "fileName" TEXT NOT NULL,
  "originalFileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "failureReason" TEXT,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SalesMarketingManagerAttachment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SalesMarketingSalesDeal" (
  "id" TEXT NOT NULL,
  "assignmentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "brand" "BillingBrand" NOT NULL,
  "dealDate" DATE NOT NULL,
  "clientName" TEXT NOT NULL,
  "companyName" TEXT,
  "jobType" TEXT NOT NULL,
  "contractValue" INTEGER NOT NULL,
  "contractNumber" TEXT,
  "paymentStatus" "SalesMarketingManagerPaymentStatus" NOT NULL,
  "amountReceived" INTEGER NOT NULL DEFAULT 0,
  "prospectSource" TEXT,
  "firstApproachBy" TEXT,
  "firstApproachDate" DATE,
  "relatedProspectId" TEXT,
  "note" TEXT,
  "isComplete" BOOLEAN NOT NULL DEFAULT false,
  "deletedAt" TIMESTAMP(3),
  "createdByUserId" TEXT NOT NULL,
  "updatedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SalesMarketingSalesDeal_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SalesMarketingManagerAssignment_userId_brand_key"
  ON "SalesMarketingManagerAssignment"("userId", "brand");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerAssignment_brand_isActive_idx"
  ON "SalesMarketingManagerAssignment"("brand", "isActive");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerAssignment_activationDate_idx"
  ON "SalesMarketingManagerAssignment"("activationDate");

CREATE UNIQUE INDEX IF NOT EXISTS "SalesMarketingManagerDailyReport_assignmentId_reportDate_key"
  ON "SalesMarketingManagerDailyReport"("assignmentId", "reportDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerDailyReport_userId_reportDate_idx"
  ON "SalesMarketingManagerDailyReport"("userId", "reportDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerDailyReport_brand_reportDate_idx"
  ON "SalesMarketingManagerDailyReport"("brand", "reportDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerDailyReport_status_reportDate_idx"
  ON "SalesMarketingManagerDailyReport"("status", "reportDate");

CREATE UNIQUE INDEX IF NOT EXISTS "SalesMarketingManagerDailyDetail_reportId_category_key"
  ON "SalesMarketingManagerDailyDetail"("reportId", "category");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerDailyDetail_category_idx"
  ON "SalesMarketingManagerDailyDetail"("category");

CREATE INDEX IF NOT EXISTS "SalesMarketingManagerAttachment_managerUserId_activityDate_idx"
  ON "SalesMarketingManagerAttachment"("managerUserId", "activityDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerAttachment_brand_activityDate_idx"
  ON "SalesMarketingManagerAttachment"("brand", "activityDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerAttachment_status_createdAt_idx"
  ON "SalesMarketingManagerAttachment"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerAttachment_driveFileId_idx"
  ON "SalesMarketingManagerAttachment"("driveFileId");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerAttachment_reportId_idx"
  ON "SalesMarketingManagerAttachment"("reportId");
CREATE INDEX IF NOT EXISTS "SalesMarketingManagerAttachment_salesDealId_idx"
  ON "SalesMarketingManagerAttachment"("salesDealId");

CREATE INDEX IF NOT EXISTS "SalesMarketingSalesDeal_userId_dealDate_idx"
  ON "SalesMarketingSalesDeal"("userId", "dealDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingSalesDeal_brand_dealDate_idx"
  ON "SalesMarketingSalesDeal"("brand", "dealDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingSalesDeal_paymentStatus_dealDate_idx"
  ON "SalesMarketingSalesDeal"("paymentStatus", "dealDate");
CREATE INDEX IF NOT EXISTS "SalesMarketingSalesDeal_relatedProspectId_idx"
  ON "SalesMarketingSalesDeal"("relatedProspectId");
CREATE INDEX IF NOT EXISTS "SalesMarketingSalesDeal_deletedAt_idx"
  ON "SalesMarketingSalesDeal"("deletedAt");

DO $$ BEGIN
  ALTER TABLE "SalesMarketingManagerAssignment"
    ADD CONSTRAINT "SalesMarketingManagerAssignment_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingManagerAssignment"
    ADD CONSTRAINT "SalesMarketingManagerAssignment_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingManagerDailyReport"
    ADD CONSTRAINT "SalesMarketingManagerDailyReport_assignmentId_fkey"
    FOREIGN KEY ("assignmentId") REFERENCES "SalesMarketingManagerAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingManagerDailyReport"
    ADD CONSTRAINT "SalesMarketingManagerDailyReport_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingManagerDailyReport"
    ADD CONSTRAINT "SalesMarketingManagerDailyReport_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingManagerDailyDetail"
    ADD CONSTRAINT "SalesMarketingManagerDailyDetail_reportId_fkey"
    FOREIGN KEY ("reportId") REFERENCES "SalesMarketingManagerDailyReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingManagerAttachment"
    ADD CONSTRAINT "SalesMarketingManagerAttachment_reportId_fkey"
    FOREIGN KEY ("reportId") REFERENCES "SalesMarketingManagerDailyReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingManagerAttachment"
    ADD CONSTRAINT "SalesMarketingManagerAttachment_detailId_fkey"
    FOREIGN KEY ("detailId") REFERENCES "SalesMarketingManagerDailyDetail"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingManagerAttachment"
    ADD CONSTRAINT "SalesMarketingManagerAttachment_salesDealId_fkey"
    FOREIGN KEY ("salesDealId") REFERENCES "SalesMarketingSalesDeal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingManagerAttachment"
    ADD CONSTRAINT "SalesMarketingManagerAttachment_uploaderUserId_fkey"
    FOREIGN KEY ("uploaderUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingSalesDeal"
    ADD CONSTRAINT "SalesMarketingSalesDeal_assignmentId_fkey"
    FOREIGN KEY ("assignmentId") REFERENCES "SalesMarketingManagerAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingSalesDeal"
    ADD CONSTRAINT "SalesMarketingSalesDeal_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingSalesDeal"
    ADD CONSTRAINT "SalesMarketingSalesDeal_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingSalesDeal"
    ADD CONSTRAINT "SalesMarketingSalesDeal_updatedByUserId_fkey"
    FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "SalesMarketingSalesDeal"
    ADD CONSTRAINT "SalesMarketingSalesDeal_relatedProspectId_fkey"
    FOREIGN KEY ("relatedProspectId") REFERENCES "SalesMarketingProspect"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
