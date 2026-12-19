"use server";

import {
  SalesPortalActivityCategory,
  SalesPortalActivitySource,
  SalesPortalCampaignStatus,
  SalesPortalChannel,
  SalesPortalContactType,
  SalesPortalFollowUpStatus,
  SalesPortalLeadDirection,
  SalesPortalLeadSource,
  SalesPortalLostReason,
  SalesPortalOpportunityStage,
  SalesPortalTargetMetric,
} from "@prisma/client";
import { revalidatePath } from "next/cache";

import { prisma } from "@/lib/prisma";
import { normalizeContact, requireSalesAdmin } from "@/lib/sales-portal";
import { uploadSalesMarketingEvidence } from "@/lib/google-drive";
import { validateSalesStageChange } from "@/lib/sales-portal-rules";
import { resolveSalesService } from "@/lib/sales-service-catalog";

function text(formData: FormData, name: string, maxLength = 500) {
  return String(formData.get(name) ?? "").trim().slice(0, maxLength);
}

function required(formData: FormData, name: string, label: string, maxLength = 500) {
  const value = text(formData, name, maxLength);
  if (!value) throw new Error(`${label} wajib diisi.`);
  return value;
}

function integer(formData: FormData, name: string, minimum = 0) {
  const value = Number(text(formData, name));
  if (!Number.isInteger(value) || value < minimum) throw new Error(`${name} tidak valid.`);
  return value;
}

function dateValue(formData: FormData, name: string, requiredValue = true) {
  const raw = text(formData, name);
  if (!raw && !requiredValue) return null;
  const value = new Date(raw);
  if (!raw || Number.isNaN(value.getTime())) throw new Error(`${name} tidak valid.`);
  return value;
}

function enumValue<T extends Record<string, string>>(formData: FormData, name: string, values: T) {
  const value = text(formData, name);
  if (!Object.values(values).includes(value)) throw new Error(`${name} tidak valid.`);
  return value as T[keyof T];
}

async function audit(actorUserId: string, action: string, entityType: string, entityId: string, before?: unknown, after?: unknown) {
  await prisma.salesPortalAuditLog.create({
    data: { actorUserId, action, entityType, entityId, before: before as never, after: after as never },
  });
}

export async function createOpportunityAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const brandId = required(formData, "brandId", "Brand");
  const picUserId = required(formData, "picUserId", "PIC");
  const customerName = required(formData, "customerName", "Nama calon klien", 120);
  const contactValue = required(formData, "contactValue", "Kontak", 180);
  const brand = await prisma.salesPortalBrand.findFirst({
    where: { id: brandId, isActive: true, deletedAt: null },
    select: { slug: true },
  });
  if (!brand) throw new Error("Brand tidak ditemukan atau sudah tidak aktif.");
  const serviceName = resolveSalesService(
    brand.slug,
    required(formData, "servicePreset", "Layanan", 160),
    text(formData, "serviceOther", 160),
  );
  const dueAt = dateValue(formData, "followUpAt", false);
  const normalizedContact = normalizeContact(contactValue);

  const opportunity = await prisma.$transaction(async (tx) => {
    const existingContact = await tx.salesPortalContact.findFirst({
      where: { normalizedValue: normalizedContact, deletedAt: null, anonymizedAt: null },
      select: { customer: { select: { id: true } } },
    });
    const customer = existingContact?.customer ?? await tx.salesPortalCustomer.create({
        data: {
          name: customerName,
          company: text(formData, "company", 120) || null,
          notes: text(formData, "notes", 1000) || null,
          contacts: {
            create: {
              type: enumValue(formData, "contactType", SalesPortalContactType),
              value: contactValue,
              normalizedValue: normalizedContact,
              isPrimary: true,
            },
          },
        },
      });
    const created = await tx.salesPortalOpportunity.create({
      data: {
        customerId: customer.id,
        brandId,
        serviceName,
        direction: enumValue(formData, "direction", SalesPortalLeadDirection),
        firstSource: enumValue(formData, "firstSource", SalesPortalLeadSource),
        sourceNote: text(formData, "sourceNote", 240) || null,
        primaryCampaignId: text(formData, "primaryCampaignId") || null,
        channel: enumValue(formData, "channel", SalesPortalChannel),
        estimatedValue: integer(formData, "estimatedValue"),
        currentPicUserId: picUserId,
        createdByUserId: user.id,
        neededAt: dateValue(formData, "neededAt", false),
        notes: text(formData, "notes", 1000) || null,
        stageHistory: { create: { toStage: SalesPortalOpportunityStage.NEW_LEAD, actorUserId: user.id } },
        picHistory: { create: { toUserId: picUserId, changedById: user.id, note: "PIC awal" } },
      },
    });
    if (dueAt) {
      await tx.salesPortalFollowUp.create({
        data: { opportunityId: created.id, assignedToUserId: picUserId, dueAt, createdByUserId: user.id },
      });
    }
    return created;
  });
  await audit(user.id, "CREATE", "OPPORTUNITY", opportunity.id, undefined, opportunity);
  revalidatePath("/sales");
}

export async function updateOpportunityStageAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const id = required(formData, "opportunityId", "Opportunity");
  const toStage = enumValue(formData, "stage", SalesPortalOpportunityStage);
  const existing = await prisma.salesPortalOpportunity.findUniqueOrThrow({ where: { id } });
  const finalValue = text(formData, "finalValue") ? integer(formData, "finalValue") : existing.finalValue;
  const lostReason = toStage === SalesPortalOpportunityStage.CLOSING_LOST
    ? enumValue(formData, "lostReason", SalesPortalLostReason)
    : null;
  const validationError = validateSalesStageChange({
    estimatedValue: existing.estimatedValue,
    finalValue,
    toStage,
  });
  if (validationError) throw new Error(validationError);
  const updated = await prisma.$transaction(async (tx) => {
    const closedAt = toStage === SalesPortalOpportunityStage.CLOSING_WON || toStage === SalesPortalOpportunityStage.CLOSING_LOST
      ? new Date()
      : null;
    const result = await tx.salesPortalOpportunity.update({
      where: { id },
      data: {
        stage: toStage,
        finalValue,
        lostReason,
        wonAt: toStage === SalesPortalOpportunityStage.CLOSING_WON ? closedAt : null,
        lostAt: toStage === SalesPortalOpportunityStage.CLOSING_LOST ? closedAt : null,
      },
    });
    await tx.salesPortalStageHistory.create({
      data: { opportunityId: id, fromStage: existing.stage, toStage, actorUserId: user.id, note: text(formData, "note", 500) || null },
    });
    if (closedAt) {
      const retentionUntil = new Date(closedAt);
      retentionUntil.setFullYear(retentionUntil.getFullYear() + 1);
      await tx.salesPortalContact.updateMany({
        where: { customerId: existing.customerId, anonymizedAt: null },
        data: { retentionUntil },
      });
    }
    return result;
  });
  await audit(user.id, "UPDATE_STAGE", "OPPORTUNITY", id, existing, updated);
  revalidatePath("/sales");
}

export async function transferOpportunityAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const id = required(formData, "opportunityId", "Opportunity");
  const toUserId = required(formData, "picUserId", "PIC");
  const existing = await prisma.salesPortalOpportunity.findUniqueOrThrow({ where: { id } });
  await prisma.$transaction([
    prisma.salesPortalOpportunity.update({ where: { id }, data: { currentPicUserId: toUserId } }),
    prisma.salesPortalPicHistory.create({ data: { opportunityId: id, fromUserId: existing.currentPicUserId, toUserId, changedById: user.id, note: text(formData, "note", 300) || null } }),
  ]);
  await audit(user.id, "TRANSFER_PIC", "OPPORTUNITY", id, { pic: existing.currentPicUserId }, { pic: toUserId });
  revalidatePath("/sales");
}

export async function scheduleFollowUpAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const opportunityId = required(formData, "opportunityId", "Opportunity");
  const assignedToUserId = required(formData, "assignedToUserId", "PIC");
  const created = await prisma.salesPortalFollowUp.create({ data: { opportunityId, assignedToUserId, dueAt: dateValue(formData, "dueAt")!, createdByUserId: user.id } });
  await audit(user.id, "CREATE", "FOLLOW_UP", created.id, undefined, created);
  revalidatePath("/sales");
}

export async function completeFollowUpAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const id = required(formData, "followUpId", "Follow-up");
  const before = await prisma.salesPortalFollowUp.findUniqueOrThrow({ where: { id } });
  const after = await prisma.salesPortalFollowUp.update({ where: { id }, data: { status: SalesPortalFollowUpStatus.COMPLETED, completedAt: new Date(), outcome: text(formData, "outcome", 500) || "Selesai" } });
  await audit(user.id, "COMPLETE", "FOLLOW_UP", id, before, after);
  revalidatePath("/sales");
}

export async function createActivityAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const activityDate = dateValue(formData, "activityDate")!;
  const activityType = required(formData, "activityType", "Jenis aktivitas", 100);
  const evidenceFile = formData.get("evidenceFile");
  const uploaded = evidenceFile instanceof File && evidenceFile.size > 0
    ? await uploadSalesMarketingEvidence({
        date: activityDate,
        employeeName: user.name,
        file: evidenceFile,
        title: activityType,
      })
    : null;
  const activity = await prisma.salesPortalActivity.create({ data: {
    userId: required(formData, "userId", "Pelaksana"), brandId: required(formData, "brandId", "Brand"),
    category: enumValue(formData, "category", SalesPortalActivityCategory), activityType,
    metric: text(formData, "metric") ? enumValue(formData, "metric", SalesPortalTargetMetric) : null,
    activityDate, count: integer(formData, "count", 1), notes: text(formData, "notes", 700) || null,
    opportunityId: text(formData, "opportunityId") || null, campaignId: text(formData, "campaignId") || null,
    source: SalesPortalActivitySource.MANUAL, createdByUserId: user.id,
    evidence: uploaded ? { create: {
      uploaderUserId: user.id,
      driveFileId: uploaded.fileId,
      driveUrl: uploaded.url,
      fileName: uploaded.fileName,
      mimeType: uploaded.mimeType,
      fileSize: uploaded.fileSize,
      retentionUntil: new Date(activityDate.getFullYear() + 1, activityDate.getMonth(), activityDate.getDate()),
    } } : undefined,
  } });
  await audit(user.id, "CREATE", "ACTIVITY", activity.id, undefined, activity);
  revalidatePath("/sales");
}

export async function createCampaignAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const campaign = await prisma.salesPortalCampaign.create({ data: {
    brandId: required(formData, "brandId", "Brand"), name: required(formData, "name", "Nama campaign", 160), platform: required(formData, "platform", "Platform", 80),
    objective: text(formData, "objective", 500) || null, startsAt: dateValue(formData, "startsAt")!, endsAt: dateValue(formData, "endsAt", false),
    budget: integer(formData, "budget"), status: enumValue(formData, "status", SalesPortalCampaignStatus), picUserId: text(formData, "picUserId") || null, createdByUserId: user.id,
  } });
  await audit(user.id, "CREATE", "CAMPAIGN", campaign.id, undefined, campaign);
  revalidatePath("/sales");
}

export async function createCampaignSpendAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const spend = await prisma.salesPortalCampaignSpend.create({ data: { campaignId: required(formData, "campaignId", "Campaign"), spendDate: dateValue(formData, "spendDate")!, amount: integer(formData, "amount", 1), note: text(formData, "note", 300) || null, createdByUserId: user.id } });
  await audit(user.id, "CREATE", "CAMPAIGN_SPEND", spend.id, undefined, spend);
  revalidatePath("/sales");
}

export async function createTargetAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const target = await prisma.salesPortalTarget.create({ data: { userId: required(formData, "userId", "Karyawan"), brandId: required(formData, "brandId", "Brand"), metric: enumValue(formData, "metric", SalesPortalTargetMetric), targetValue: integer(formData, "targetValue", 1), effectiveFrom: dateValue(formData, "effectiveFrom")!, effectiveUntil: dateValue(formData, "effectiveUntil", false), createdByUserId: user.id } });
  await audit(user.id, "CREATE", "TARGET", target.id, undefined, target);
  revalidatePath("/sales");
}

export async function createBrandAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const name = required(formData, "name", "Nama brand", 100);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const brand = await prisma.salesPortalBrand.create({ data: { name, slug } });
  await audit(user.id, "CREATE", "BRAND", brand.id, undefined, brand);
  revalidatePath("/sales");
}

export async function assignBrandAction(formData: FormData) {
  const { user } = await requireSalesAdmin();
  const userId = required(formData, "userId", "Karyawan");
  const brandId = required(formData, "brandId", "Brand");
  const assignment = await prisma.salesPortalStaffBrand.upsert({ where: { userId_brandId: { userId, brandId } }, create: { userId, brandId, createdByUserId: user.id }, update: { isActive: true, effectiveUntil: null } });
  await audit(user.id, "ASSIGN", "STAFF_BRAND", assignment.id, undefined, assignment);
  revalidatePath("/sales");
}
