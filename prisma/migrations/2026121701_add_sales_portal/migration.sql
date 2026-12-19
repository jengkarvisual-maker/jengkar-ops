-- CreateEnum
CREATE TYPE "SalesPortalRole" AS ENUM ('ADMIN', 'OWNER_VIEWER');

-- CreateEnum
CREATE TYPE "SalesPortalContactType" AS ENUM ('PHONE', 'WHATSAPP', 'EMAIL', 'INSTAGRAM', 'OTHER');

-- CreateEnum
CREATE TYPE "SalesPortalLeadDirection" AS ENUM ('INBOUND', 'OUTBOUND', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "SalesPortalLeadSource" AS ENUM ('INSTAGRAM_ORGANIC', 'INSTAGRAM_ADS', 'WEBSITE', 'WHATSAPP_DIRECT', 'CUSTOMER_REFERRAL', 'PARTNER_REFERRAL', 'WALK_IN', 'APPROACHING_INSTAGRAM', 'APPROACHING_WHATSAPP', 'EMAIL_OUTREACH', 'NETWORKING', 'PARTNERSHIP', 'OTHER', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "SalesPortalChannel" AS ENUM ('WHATSAPP', 'INSTAGRAM', 'EMAIL', 'PHONE', 'OFFLINE', 'OTHER', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "SalesPortalOpportunityStage" AS ENUM ('NEW_LEAD', 'CONTACTED', 'QUALIFIED', 'PROPOSAL_SENT', 'NEGOTIATION', 'CLOSING_WON', 'CLOSING_LOST');

-- CreateEnum
CREATE TYPE "SalesPortalLostReason" AS ENUM ('PRICE', 'SCHEDULE', 'NO_RESPONSE', 'COMPETITOR', 'NEED_CANCELED', 'OTHER');

-- CreateEnum
CREATE TYPE "SalesPortalFollowUpStatus" AS ENUM ('PENDING', 'COMPLETED', 'CANCELED');

-- CreateEnum
CREATE TYPE "SalesPortalCampaignStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELED');

-- CreateEnum
CREATE TYPE "SalesPortalActivityCategory" AS ENUM ('MARKETING', 'SALES');

-- CreateEnum
CREATE TYPE "SalesPortalActivitySource" AS ENUM ('MANUAL', 'PIPELINE');

-- CreateEnum
CREATE TYPE "SalesPortalTargetMetric" AS ENUM ('INSTAGRAM_POST', 'THREADS_POST', 'INSTAGRAM_COMMENT', 'THREADS_COMMENT', 'REPLY', 'INSTAGRAM_STORY_REPOST', 'APPROACHING', 'FOLLOW_UP');

-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'SALES_PORTAL';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "username" TEXT;

-- CreateTable
CREATE TABLE "SalesPortalMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "SalesPortalRole" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesPortalMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalBrand" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SalesPortalBrand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalStaffBrand" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveUntil" DATE,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesPortalStaffBrand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalCustomer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "company" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "anonymizedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SalesPortalCustomer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalContact" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "type" "SalesPortalContactType" NOT NULL,
    "value" TEXT NOT NULL,
    "normalizedValue" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "retentionUntil" TIMESTAMP(3),
    "anonymizedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesPortalContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalCampaign" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "objective" TEXT,
    "startsAt" DATE NOT NULL,
    "endsAt" DATE,
    "budget" INTEGER NOT NULL DEFAULT 0,
    "status" "SalesPortalCampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "picUserId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SalesPortalCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalOpportunity" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "serviceName" TEXT NOT NULL,
    "direction" "SalesPortalLeadDirection" NOT NULL DEFAULT 'UNKNOWN',
    "firstSource" "SalesPortalLeadSource" NOT NULL DEFAULT 'UNKNOWN',
    "sourceNote" TEXT,
    "primaryCampaignId" TEXT,
    "channel" "SalesPortalChannel" NOT NULL DEFAULT 'UNKNOWN',
    "stage" "SalesPortalOpportunityStage" NOT NULL DEFAULT 'NEW_LEAD',
    "estimatedValue" INTEGER NOT NULL DEFAULT 0,
    "finalValue" INTEGER,
    "currentPicUserId" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "neededAt" TIMESTAMP(3),
    "wonAt" TIMESTAMP(3),
    "lostAt" TIMESTAMP(3),
    "lostReason" "SalesPortalLostReason",
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SalesPortalOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalPicHistory" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "fromUserId" TEXT,
    "toUserId" TEXT NOT NULL,
    "changedById" TEXT NOT NULL,
    "note" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesPortalPicHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalStageHistory" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "fromStage" "SalesPortalOpportunityStage",
    "toStage" "SalesPortalOpportunityStage" NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesPortalStageHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalFollowUp" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "assignedToUserId" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "status" "SalesPortalFollowUpStatus" NOT NULL DEFAULT 'PENDING',
    "outcome" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesPortalFollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalActivity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "opportunityId" TEXT,
    "campaignId" TEXT,
    "category" "SalesPortalActivityCategory" NOT NULL,
    "activityType" TEXT NOT NULL,
    "metric" "SalesPortalTargetMetric",
    "activityDate" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "source" "SalesPortalActivitySource" NOT NULL DEFAULT 'MANUAL',
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SalesPortalActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalTarget" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "metric" "SalesPortalTargetMetric" NOT NULL,
    "targetValue" INTEGER NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveUntil" DATE,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesPortalTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalCampaignSpend" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "spendDate" DATE NOT NULL,
    "amount" INTEGER NOT NULL,
    "note" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesPortalCampaignSpend_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesPortalAuditLog" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesPortalAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SalesPortalMembership_userId_key" ON "SalesPortalMembership"("userId");

-- CreateIndex
CREATE INDEX "SalesPortalMembership_role_isActive_idx" ON "SalesPortalMembership"("role", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "SalesPortalBrand_slug_key" ON "SalesPortalBrand"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "SalesPortalBrand_name_key" ON "SalesPortalBrand"("name");

-- CreateIndex
CREATE INDEX "SalesPortalBrand_isActive_name_idx" ON "SalesPortalBrand"("isActive", "name");

-- CreateIndex
CREATE INDEX "SalesPortalStaffBrand_brandId_isActive_idx" ON "SalesPortalStaffBrand"("brandId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "SalesPortalStaffBrand_userId_brandId_key" ON "SalesPortalStaffBrand"("userId", "brandId");

-- CreateIndex
CREATE INDEX "SalesPortalCustomer_name_idx" ON "SalesPortalCustomer"("name");

-- CreateIndex
CREATE INDEX "SalesPortalCustomer_createdAt_idx" ON "SalesPortalCustomer"("createdAt");

-- CreateIndex
CREATE INDEX "SalesPortalContact_normalizedValue_idx" ON "SalesPortalContact"("normalizedValue");

-- CreateIndex
CREATE INDEX "SalesPortalContact_customerId_isPrimary_idx" ON "SalesPortalContact"("customerId", "isPrimary");

-- CreateIndex
CREATE INDEX "SalesPortalContact_retentionUntil_anonymizedAt_idx" ON "SalesPortalContact"("retentionUntil", "anonymizedAt");

-- CreateIndex
CREATE INDEX "SalesPortalCampaign_brandId_startsAt_endsAt_idx" ON "SalesPortalCampaign"("brandId", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "SalesPortalCampaign_status_startsAt_idx" ON "SalesPortalCampaign"("status", "startsAt");

-- CreateIndex
CREATE INDEX "SalesPortalOpportunity_stage_updatedAt_idx" ON "SalesPortalOpportunity"("stage", "updatedAt");

-- CreateIndex
CREATE INDEX "SalesPortalOpportunity_currentPicUserId_stage_idx" ON "SalesPortalOpportunity"("currentPicUserId", "stage");

-- CreateIndex
CREATE INDEX "SalesPortalOpportunity_brandId_createdAt_idx" ON "SalesPortalOpportunity"("brandId", "createdAt");

-- CreateIndex
CREATE INDEX "SalesPortalOpportunity_primaryCampaignId_idx" ON "SalesPortalOpportunity"("primaryCampaignId");

-- CreateIndex
CREATE INDEX "SalesPortalPicHistory_opportunityId_changedAt_idx" ON "SalesPortalPicHistory"("opportunityId", "changedAt");

-- CreateIndex
CREATE INDEX "SalesPortalStageHistory_opportunityId_createdAt_idx" ON "SalesPortalStageHistory"("opportunityId", "createdAt");

-- CreateIndex
CREATE INDEX "SalesPortalStageHistory_toStage_createdAt_idx" ON "SalesPortalStageHistory"("toStage", "createdAt");

-- CreateIndex
CREATE INDEX "SalesPortalFollowUp_assignedToUserId_status_dueAt_idx" ON "SalesPortalFollowUp"("assignedToUserId", "status", "dueAt");

-- CreateIndex
CREATE INDEX "SalesPortalFollowUp_opportunityId_status_idx" ON "SalesPortalFollowUp"("opportunityId", "status");

-- CreateIndex
CREATE INDEX "SalesPortalActivity_userId_activityDate_idx" ON "SalesPortalActivity"("userId", "activityDate");

-- CreateIndex
CREATE INDEX "SalesPortalActivity_brandId_activityDate_idx" ON "SalesPortalActivity"("brandId", "activityDate");

-- CreateIndex
CREATE INDEX "SalesPortalActivity_metric_activityDate_idx" ON "SalesPortalActivity"("metric", "activityDate");

-- CreateIndex
CREATE INDEX "SalesPortalTarget_userId_brandId_effectiveFrom_idx" ON "SalesPortalTarget"("userId", "brandId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "SalesPortalTarget_metric_effectiveFrom_effectiveUntil_idx" ON "SalesPortalTarget"("metric", "effectiveFrom", "effectiveUntil");

-- CreateIndex
CREATE INDEX "SalesPortalCampaignSpend_campaignId_spendDate_idx" ON "SalesPortalCampaignSpend"("campaignId", "spendDate");

-- CreateIndex
CREATE INDEX "SalesPortalAuditLog_entityType_entityId_createdAt_idx" ON "SalesPortalAuditLog"("entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "SalesPortalAuditLog_actorUserId_createdAt_idx" ON "SalesPortalAuditLog"("actorUserId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- AddForeignKey
ALTER TABLE "SalesPortalMembership" ADD CONSTRAINT "SalesPortalMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalStaffBrand" ADD CONSTRAINT "SalesPortalStaffBrand_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalStaffBrand" ADD CONSTRAINT "SalesPortalStaffBrand_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "SalesPortalBrand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalStaffBrand" ADD CONSTRAINT "SalesPortalStaffBrand_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalContact" ADD CONSTRAINT "SalesPortalContact_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "SalesPortalCustomer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalCampaign" ADD CONSTRAINT "SalesPortalCampaign_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "SalesPortalBrand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalCampaign" ADD CONSTRAINT "SalesPortalCampaign_picUserId_fkey" FOREIGN KEY ("picUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalCampaign" ADD CONSTRAINT "SalesPortalCampaign_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalOpportunity" ADD CONSTRAINT "SalesPortalOpportunity_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "SalesPortalCustomer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalOpportunity" ADD CONSTRAINT "SalesPortalOpportunity_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "SalesPortalBrand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalOpportunity" ADD CONSTRAINT "SalesPortalOpportunity_primaryCampaignId_fkey" FOREIGN KEY ("primaryCampaignId") REFERENCES "SalesPortalCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalOpportunity" ADD CONSTRAINT "SalesPortalOpportunity_currentPicUserId_fkey" FOREIGN KEY ("currentPicUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalOpportunity" ADD CONSTRAINT "SalesPortalOpportunity_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalPicHistory" ADD CONSTRAINT "SalesPortalPicHistory_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "SalesPortalOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalPicHistory" ADD CONSTRAINT "SalesPortalPicHistory_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalPicHistory" ADD CONSTRAINT "SalesPortalPicHistory_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalPicHistory" ADD CONSTRAINT "SalesPortalPicHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalStageHistory" ADD CONSTRAINT "SalesPortalStageHistory_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "SalesPortalOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalStageHistory" ADD CONSTRAINT "SalesPortalStageHistory_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalFollowUp" ADD CONSTRAINT "SalesPortalFollowUp_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "SalesPortalOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalFollowUp" ADD CONSTRAINT "SalesPortalFollowUp_assignedToUserId_fkey" FOREIGN KEY ("assignedToUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalFollowUp" ADD CONSTRAINT "SalesPortalFollowUp_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalActivity" ADD CONSTRAINT "SalesPortalActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalActivity" ADD CONSTRAINT "SalesPortalActivity_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "SalesPortalBrand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalActivity" ADD CONSTRAINT "SalesPortalActivity_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "SalesPortalOpportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalActivity" ADD CONSTRAINT "SalesPortalActivity_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "SalesPortalCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalActivity" ADD CONSTRAINT "SalesPortalActivity_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalTarget" ADD CONSTRAINT "SalesPortalTarget_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalTarget" ADD CONSTRAINT "SalesPortalTarget_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "SalesPortalBrand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalTarget" ADD CONSTRAINT "SalesPortalTarget_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalCampaignSpend" ADD CONSTRAINT "SalesPortalCampaignSpend_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "SalesPortalCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalCampaignSpend" ADD CONSTRAINT "SalesPortalCampaignSpend_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalAuditLog" ADD CONSTRAINT "SalesPortalAuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
