-- OPS mirror for one-way Planner -> OPS calendar sync.
-- All changes are additive so existing operational data remains readable.

CREATE TABLE "PlannerCalendarEventMirror" (
  "id" TEXT NOT NULL,
  "externalId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "brand" TEXT,
  "brandColor" TEXT,
  "eventDate" DATE NOT NULL,
  "startTime" TEXT,
  "endTime" TEXT,
  "location" TEXT,
  "preparationItems" TEXT,
  "status" TEXT NOT NULL,
  "opsBriefing" BOOLEAN NOT NULL DEFAULT false,
  "opsAssignable" BOOLEAN NOT NULL DEFAULT false,
  "isDeleted" BOOLEAN NOT NULL DEFAULT false,
  "isCancelled" BOOLEAN NOT NULL DEFAULT false,
  "sourceUpdatedAt" TIMESTAMP(3) NOT NULL,
  "sourceVersion" TEXT,
  "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "PlannerCalendarEventMirror_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlannerWebhookEvent" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "externalId" TEXT NOT NULL,
  "eventName" TEXT NOT NULL,
  "sourceUpdatedAt" TIMESTAMP(3) NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'PROCESSED',
  "error" TEXT,

  CONSTRAINT "PlannerWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlannerDailyBriefingAck" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "briefingDate" DATE NOT NULL,
  "briefingType" TEXT NOT NULL,
  "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "PlannerDailyBriefingAck_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "DailyProgress"
  ADD COLUMN "source" TEXT,
  ADD COLUMN "plannerEventId" TEXT,
  ADD COLUMN "plannerEventMirrorId" TEXT,
  ADD COLUMN "plannerEventSourceUpdatedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "PlannerCalendarEventMirror_externalId_key" ON "PlannerCalendarEventMirror"("externalId");
CREATE INDEX "PlannerCalendarEventMirror_eventDate_status_isDeleted_idx" ON "PlannerCalendarEventMirror"("eventDate", "status", "isDeleted");
CREATE INDEX "PlannerCalendarEventMirror_opsBriefing_eventDate_idx" ON "PlannerCalendarEventMirror"("opsBriefing", "eventDate");
CREATE INDEX "PlannerCalendarEventMirror_opsAssignable_eventDate_idx" ON "PlannerCalendarEventMirror"("opsAssignable", "eventDate");
CREATE INDEX "PlannerCalendarEventMirror_lastSyncedAt_idx" ON "PlannerCalendarEventMirror"("lastSyncedAt");

CREATE UNIQUE INDEX "PlannerWebhookEvent_eventId_key" ON "PlannerWebhookEvent"("eventId");
CREATE INDEX "PlannerWebhookEvent_externalId_idx" ON "PlannerWebhookEvent"("externalId");
CREATE INDEX "PlannerWebhookEvent_receivedAt_idx" ON "PlannerWebhookEvent"("receivedAt");

CREATE UNIQUE INDEX "PlannerDailyBriefingAck_userId_briefingDate_briefingType_key" ON "PlannerDailyBriefingAck"("userId", "briefingDate", "briefingType");
CREATE INDEX "PlannerDailyBriefingAck_briefingDate_briefingType_idx" ON "PlannerDailyBriefingAck"("briefingDate", "briefingType");

CREATE INDEX "DailyProgress_plannerEventId_idx" ON "DailyProgress"("plannerEventId");
CREATE INDEX "DailyProgress_plannerEventMirrorId_idx" ON "DailyProgress"("plannerEventMirrorId");

ALTER TABLE "DailyProgress"
  ADD CONSTRAINT "DailyProgress_plannerEventMirrorId_fkey"
  FOREIGN KEY ("plannerEventMirrorId") REFERENCES "PlannerCalendarEventMirror"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PlannerDailyBriefingAck"
  ADD CONSTRAINT "PlannerDailyBriefingAck_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
