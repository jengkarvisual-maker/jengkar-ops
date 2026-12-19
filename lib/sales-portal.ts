import {
  SalesPortalFollowUpStatus,
  SalesPortalOpportunityStage,
  SalesPortalRole,
} from "@prisma/client";
import { redirect } from "next/navigation";

import { requireSalesPortalUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const SALES_STAGE_LABELS: Record<SalesPortalOpportunityStage, string> = {
  NEW_LEAD: "Lead baru",
  CONTACTED: "Sudah dihubungi",
  QUALIFIED: "Qualified",
  PROPOSAL_SENT: "Penawaran dikirim",
  NEGOTIATION: "Negosiasi",
  CLOSING_WON: "Closing won",
  CLOSING_LOST: "Closing lost",
};

export const SALES_STAGE_ORDER = Object.values(SalesPortalOpportunityStage);

export async function requireSalesMembership() {
  const user = await requireSalesPortalUser();
  const membership = await prisma.salesPortalMembership.findUnique({
    where: { userId: user.id },
  });

  if (!membership?.isActive) {
    redirect("/unauthorized");
  }

  return { user, membership };
}

export async function requireSalesAdmin() {
  const context = await requireSalesMembership();

  if (context.membership.role !== SalesPortalRole.ADMIN) {
    throw new Error("Akun owner.sales bersifat read-only.");
  }

  return context;
}

export function getMonthRange(monthKey?: string) {
  const now = new Date();
  const fallback = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const normalized = /^\d{4}-\d{2}$/.test(monthKey ?? "") ? monthKey! : fallback;
  const [year, month] = normalized.split("-").map(Number);
  return {
    monthKey: normalized,
    start: new Date(year, month - 1, 1),
    end: new Date(year, month, 1),
  };
}

export async function getSalesPortalData(monthKey?: string) {
  const { user, membership } = await requireSalesMembership();
  const range = getMonthRange(monthKey);
  const now = new Date();

  const [staff, brands, opportunities, followUps, campaigns, activities, targets, stageGroups] =
    await Promise.all([
      prisma.user.findMany({
        where: { role: "SALES_PORTAL", isActive: true, salesPortalMembership: { isActive: true } },
        select: { id: true, name: true, username: true, salesPortalMembership: { select: { role: true } } },
        orderBy: { username: "asc" },
      }),
      prisma.salesPortalBrand.findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: { name: "asc" },
      }),
      prisma.salesPortalOpportunity.findMany({
        where: { deletedAt: null },
        include: {
          customer: { include: { contacts: { where: { deletedAt: null }, orderBy: { isPrimary: "desc" }, take: 2 } } },
          brand: true,
          currentPic: { select: { id: true, name: true, username: true } },
          primaryCampaign: { select: { id: true, name: true } },
          followUps: { where: { status: SalesPortalFollowUpStatus.PENDING }, orderBy: { dueAt: "asc" }, take: 1 },
        },
        orderBy: { updatedAt: "desc" },
        take: 120,
      }),
      prisma.salesPortalFollowUp.findMany({
        where: { status: SalesPortalFollowUpStatus.PENDING },
        include: {
          opportunity: { include: { customer: true, brand: true } },
          assignedTo: { select: { name: true, username: true } },
        },
        orderBy: { dueAt: "asc" },
        take: 60,
      }),
      prisma.salesPortalCampaign.findMany({
        where: { deletedAt: null },
        include: {
          brand: true,
          pic: { select: { name: true, username: true } },
          spends: { where: { spendDate: { gte: range.start, lt: range.end } } },
          opportunities: { where: { deletedAt: null }, select: { stage: true, finalValue: true } },
        },
        orderBy: { startsAt: "desc" },
        take: 60,
      }),
      prisma.salesPortalActivity.findMany({
        where: { deletedAt: null, activityDate: { gte: range.start, lt: range.end } },
        include: { user: { select: { name: true, username: true } }, brand: true, evidence: { where: { deletedAt: null } } },
        orderBy: [{ activityDate: "desc" }, { createdAt: "desc" }],
        take: 120,
      }),
      prisma.salesPortalTarget.findMany({
        where: {
          effectiveFrom: { lt: range.end },
          OR: [{ effectiveUntil: null }, { effectiveUntil: { gte: range.start } }],
        },
        include: { user: { select: { name: true, username: true } }, brand: true },
        orderBy: [{ user: { username: "asc" } }, { metric: "asc" }],
      }),
      prisma.salesPortalOpportunity.groupBy({
        by: ["stage"],
        where: { deletedAt: null },
        _count: { _all: true },
        _sum: { estimatedValue: true, finalValue: true },
      }),
    ]);

  const wonThisMonth = opportunities.filter(
    (item) => item.stage === SalesPortalOpportunityStage.CLOSING_WON && item.wonAt && item.wonAt >= range.start && item.wonAt < range.end,
  );

  return {
    user,
    membership,
    range,
    now,
    staff,
    brands,
    opportunities,
    followUps,
    campaigns,
    activities,
    targets,
    stageGroups,
    summary: {
      activePipeline: opportunities.filter((item) => !item.stage.startsWith("CLOSING_")).length,
      overdueFollowUps: followUps.filter((item) => item.dueAt < now).length,
      wonCount: wonThisMonth.length,
      wonRevenue: wonThisMonth.reduce((sum, item) => sum + (item.finalValue ?? 0), 0),
    },
  };
}

export function normalizeContact(value: string) {
  return value.trim().toLowerCase().replace(/[\s()-]/g, "");
}
