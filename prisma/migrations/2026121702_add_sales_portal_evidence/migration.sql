-- CreateTable
CREATE TABLE "SalesPortalEvidence" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT,
    "activityId" TEXT,
    "campaignId" TEXT,
    "uploaderUserId" TEXT NOT NULL,
    "driveFileId" TEXT NOT NULL,
    "driveUrl" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "retentionUntil" TIMESTAMP(3) NOT NULL,
    "anonymizedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesPortalEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SalesPortalEvidence_opportunityId_idx" ON "SalesPortalEvidence"("opportunityId");

-- CreateIndex
CREATE INDEX "SalesPortalEvidence_activityId_idx" ON "SalesPortalEvidence"("activityId");

-- CreateIndex
CREATE INDEX "SalesPortalEvidence_campaignId_idx" ON "SalesPortalEvidence"("campaignId");

-- CreateIndex
CREATE INDEX "SalesPortalEvidence_retentionUntil_anonymizedAt_idx" ON "SalesPortalEvidence"("retentionUntil", "anonymizedAt");

-- AddForeignKey
ALTER TABLE "SalesPortalEvidence" ADD CONSTRAINT "SalesPortalEvidence_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "SalesPortalOpportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalEvidence" ADD CONSTRAINT "SalesPortalEvidence_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "SalesPortalActivity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalEvidence" ADD CONSTRAINT "SalesPortalEvidence_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "SalesPortalCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesPortalEvidence" ADD CONSTRAINT "SalesPortalEvidence_uploaderUserId_fkey" FOREIGN KEY ("uploaderUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
