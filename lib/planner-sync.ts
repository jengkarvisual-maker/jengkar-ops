import { createHmac, timingSafeEqual } from "crypto";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { addDays, formatDateInput, startOfDay } from "@/lib/utils";

const WEBHOOK_MAX_SKEW_MS = 5 * 60 * 1000;

export const plannerEventPayloadSchema = z.object({
  eventId: z.string().min(1),
  eventName: z.string().min(1),
  source: z.literal("planner.rumahjengkar.com"),
  occurredAt: z.coerce.date(),
  data: z.object({
    id: z.string().min(1),
    title: z.string().trim().min(1).max(240),
    brand: z.string().trim().max(120).nullable().optional(),
    brandColor: z.string().trim().max(20).nullable().optional(),
    date: z.coerce.date(),
    startTime: z.string().trim().max(20).nullable().optional(),
    endTime: z.string().trim().max(20).nullable().optional(),
    location: z.string().trim().max(500).nullable().optional(),
    preparationItems: z.string().trim().max(3000).nullable().optional(),
    status: z.string().trim().min(1).max(40),
    opsBriefing: z.boolean().optional().default(false),
    opsAssignable: z.boolean().optional().default(false),
    updatedAt: z.coerce.date(),
    deletedAt: z.coerce.date().nullable().optional(),
  }),
});

export type PlannerEventPayload = z.infer<typeof plannerEventPayloadSchema>;

export type PlannerCalendarItem = {
  id: string;
  externalId: string;
  title: string;
  brand: string | null;
  brandColor: string | null;
  eventDate: Date;
  startTime: string | null;
  endTime: string | null;
  location: string | null;
  preparationItems: string | null;
  status: string;
  opsBriefing: boolean;
  opsAssignable: boolean;
  isDeleted: boolean;
  isCancelled: boolean;
  sourceUpdatedAt: Date;
  progressCount: number;
};

export function getPlannerWebhookSecret() {
  return process.env.PLANNER_WEBHOOK_SECRET || process.env.OPS_PLANNER_WEBHOOK_SECRET || "";
}

function signPlannerPayload(secret: string, timestamp: string, rawBody: string) {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex")}`;
}

export function verifyPlannerWebhookSignature(input: {
  rawBody: string;
  timestamp: string | null;
  signature: string | null;
  now?: Date;
}) {
  const secret = getPlannerWebhookSecret();

  if (!secret) return { ok: false, reason: "PLANNER_WEBHOOK_SECRET belum diset." };
  if (!input.timestamp || !input.signature) return { ok: false, reason: "Header webhook Planner belum lengkap." };

  const timestampMs = Number(input.timestamp);
  if (!Number.isFinite(timestampMs)) return { ok: false, reason: "Timestamp webhook Planner tidak valid." };

  const nowMs = input.now?.getTime() ?? Date.now();
  if (Math.abs(nowMs - timestampMs) > WEBHOOK_MAX_SKEW_MS) {
    return { ok: false, reason: "Timestamp webhook Planner kedaluwarsa." };
  }

  const expected = signPlannerPayload(secret, input.timestamp, input.rawBody);
  const actualBuffer = Buffer.from(input.signature);
  const expectedBuffer = Buffer.from(expected);

  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
    return { ok: false, reason: "Signature webhook Planner tidak valid." };
  }

  return { ok: true, reason: null };
}

export async function processPlannerWebhookPayload(payload: PlannerEventPayload) {
  const parsed = plannerEventPayloadSchema.parse(payload);
  const sourceUpdatedAt = parsed.data.updatedAt;
  const isDeleted = parsed.eventName.endsWith(".deleted") || Boolean(parsed.data.deletedAt);
  const isCancelled = parsed.data.status === "batal" || isDeleted;

  return prisma.$transaction(async (tx) => {
    const insertedWebhook = await tx.plannerWebhookEvent.createMany({
      data: {
        eventId: parsed.eventId,
        externalId: parsed.data.id,
        eventName: parsed.eventName,
        sourceUpdatedAt,
      },
      skipDuplicates: true,
    });

    if (insertedWebhook.count === 0) {
      return { status: "duplicate" as const };
    }

    const existingMirror = await tx.plannerCalendarEventMirror.findUnique({
      where: { externalId: parsed.data.id },
      select: { sourceUpdatedAt: true },
    });

    if (existingMirror && existingMirror.sourceUpdatedAt > sourceUpdatedAt) {
      await tx.plannerWebhookEvent.update({
        where: { eventId: parsed.eventId },
        data: { processedAt: new Date(), status: "STALE_IGNORED" },
      });
      return { status: "stale" as const };
    }

    await tx.plannerCalendarEventMirror.upsert({
      where: { externalId: parsed.data.id },
      create: {
        externalId: parsed.data.id,
        title: parsed.data.title,
        brand: parsed.data.brand ?? null,
        brandColor: parsed.data.brandColor ?? null,
        eventDate: startOfDay(parsed.data.date),
        startTime: parsed.data.startTime ?? null,
        endTime: parsed.data.endTime ?? null,
        location: parsed.data.location ?? null,
        preparationItems: parsed.data.preparationItems ?? null,
        status: parsed.data.status,
        opsBriefing: parsed.data.opsBriefing,
        opsAssignable: parsed.data.opsAssignable,
        isDeleted,
        isCancelled,
        sourceUpdatedAt,
        sourceVersion: `${parsed.data.id}:${sourceUpdatedAt.toISOString()}`,
        lastSyncedAt: new Date(),
      },
      update: {
        title: parsed.data.title,
        brand: parsed.data.brand ?? null,
        brandColor: parsed.data.brandColor ?? null,
        eventDate: startOfDay(parsed.data.date),
        startTime: parsed.data.startTime ?? null,
        endTime: parsed.data.endTime ?? null,
        location: parsed.data.location ?? null,
        preparationItems: parsed.data.preparationItems ?? null,
        status: parsed.data.status,
        opsBriefing: parsed.data.opsBriefing,
        opsAssignable: parsed.data.opsAssignable,
        isDeleted,
        isCancelled,
        sourceUpdatedAt,
        sourceVersion: `${parsed.data.id}:${sourceUpdatedAt.toISOString()}`,
        lastSyncedAt: new Date(),
      },
    });

    await tx.plannerWebhookEvent.update({
      where: { eventId: parsed.eventId },
      data: { processedAt: new Date(), status: "PROCESSED" },
    });

    return { status: "processed" as const };
  });
}

export function getDefaultPlannerCalendarRange(now = new Date()) {
  const today = startOfDay(now);
  return {
    start: today,
    end: addDays(today, 30),
  };
}

export async function getPlannerCalendarItems(input?: {
  start?: Date;
  end?: Date;
  onlyVisible?: boolean;
}): Promise<PlannerCalendarItem[]> {
  const fallback = getDefaultPlannerCalendarRange();
  const start = input?.start ? startOfDay(input.start) : fallback.start;
  const end = input?.end ? startOfDay(input.end) : fallback.end;

  const rows = await prisma.plannerCalendarEventMirror.findMany({
    where: {
      eventDate: { gte: start, lte: end },
      ...(input?.onlyVisible === false ? {} : { isDeleted: false, status: { not: "arsip" } }),
    },
    orderBy: [{ eventDate: "asc" }, { startTime: "asc" }, { title: "asc" }],
    take: 250,
    include: {
      _count: {
        select: { progressLinks: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    externalId: row.externalId,
    title: row.title,
    brand: row.brand,
    brandColor: row.brandColor,
    eventDate: row.eventDate,
    startTime: row.startTime,
    endTime: row.endTime,
    location: row.location,
    preparationItems: row.preparationItems,
    status: row.status,
    opsBriefing: row.opsBriefing,
    opsAssignable: row.opsAssignable,
    isDeleted: row.isDeleted,
    isCancelled: row.isCancelled,
    sourceUpdatedAt: row.sourceUpdatedAt,
    progressCount: row._count.progressLinks,
  }));
}

export async function getPlannerCalendarVersion(input?: { start?: Date; end?: Date }) {
  const fallback = getDefaultPlannerCalendarRange();
  const start = input?.start ? startOfDay(input.start) : fallback.start;
  const end = input?.end ? startOfDay(input.end) : fallback.end;

  const aggregate = await prisma.plannerCalendarEventMirror.aggregate({
    where: {
      eventDate: { gte: start, lte: end },
      isDeleted: false,
      status: { not: "arsip" },
    },
    _max: { lastSyncedAt: true },
    _count: { _all: true },
  });

  return {
    version: aggregate._max.lastSyncedAt?.toISOString() ?? "empty",
    count: aggregate._count._all,
    start: formatDateInput(start),
    end: formatDateInput(end),
  };
}
