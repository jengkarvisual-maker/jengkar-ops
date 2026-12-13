import {
  BillingBrand,
  SalesMarketingManagerKpiCategory,
  SalesMarketingManagerPaymentStatus,
  UserRole,
  type Prisma,
} from "@prisma/client";

import { getBillingBrandLabel } from "@/lib/billing-submissions";
import { prisma } from "@/lib/prisma";
import {
  addDays,
  formatDateInput,
  getAppDateParts,
  getMonthBounds,
  roundNumber,
} from "@/lib/utils";

export const SALES_MARKETING_MANAGER_ACTIVATION_DATE =
  process.env.SALES_MARKETING_MANAGER_KPI_ACTIVATION_DATE || "2026-09-29";
export const SALES_MARKETING_OPERATIONAL_MANAGER_ACTIVATION_DATE =
  process.env.SALES_MARKETING_OPERATIONAL_MANAGER_ACTIVATION_DATE || "2026-09-30";
export const SALES_MARKETING_OPERATIONAL_MANAGER_EMAIL = "yongki@rumahjengkar.com";

export const MANAGER_KPI_TARGETS: Array<{
  category: SalesMarketingManagerKpiCategory;
  label: string;
  shortLabel: string;
  target: number;
  driveFolder: "Posting Instagram" | "Posting Threads" | "Comment Instagram" | "Comment Threads" | "Reply Comment" | "Repost Instagram Story" | "Approaching" | "Follow Up";
}> = [
  {
    category: SalesMarketingManagerKpiCategory.INSTAGRAM_POST,
    driveFolder: "Posting Instagram",
    label: "Posting konten Instagram",
    shortLabel: "IG Post",
    target: 1,
  },
  {
    category: SalesMarketingManagerKpiCategory.THREADS_POST,
    driveFolder: "Posting Threads",
    label: "Posting konten Threads",
    shortLabel: "Threads Post",
    target: 1,
  },
  {
    category: SalesMarketingManagerKpiCategory.INSTAGRAM_COMMENT,
    driveFolder: "Comment Instagram",
    label: "Comment di postingan Instagram orang lain",
    shortLabel: "Comment IG",
    target: 5,
  },
  {
    category: SalesMarketingManagerKpiCategory.THREADS_COMMENT,
    driveFolder: "Comment Threads",
    label: "Comment di postingan Threads orang lain",
    shortLabel: "Comment Threads",
    target: 5,
  },
  {
    category: SalesMarketingManagerKpiCategory.REPLY_COMMENT,
    driveFolder: "Reply Comment",
    label: "Reply comment di postingan sendiri atau orang lain",
    shortLabel: "Reply",
    target: 5,
  },
  {
    category: SalesMarketingManagerKpiCategory.INSTAGRAM_STORY_REPOST,
    driveFolder: "Repost Instagram Story",
    label: "Repost konten sendiri ke Instagram Story",
    shortLabel: "Story",
    target: 1,
  },
  {
    category: SalesMarketingManagerKpiCategory.APPROACHING,
    driveFolder: "Approaching",
    label: "Approaching vendor/perusahaan",
    shortLabel: "Approach",
    target: 2,
  },
  {
    category: SalesMarketingManagerKpiCategory.FOLLOW_UP,
    driveFolder: "Follow Up",
    label: "Follow-up prospek",
    shortLabel: "Follow Up",
    target: 1,
  },
];

export const MANAGER_KPI_TARGET_BY_CATEGORY = new Map(
  MANAGER_KPI_TARGETS.map((row) => [row.category, row]),
);

export const DEFAULT_SALES_MARKETING_MANAGER_ASSIGNMENTS = [
  {
    aliases: ["Cepik", "Cepi"],
    brand: BillingBrand.JENGKAR_MEDIA,
    displayName: "Cepik",
    email: "cepi@rumahjengkar.com",
    responsibility: "Jengkar Media",
  },
  {
    aliases: ["Yongki"],
    brand: BillingBrand.RUMAH_JENGKAR_INTERNAL,
    displayName: "Yongki",
    email: "yongki@rumahjengkar.com",
    responsibility: "Rumah Jengkar",
  },
  {
    aliases: ["Ndog", "Ilham", "Ilham Nasrudin"],
    brand: BillingBrand.THEPHOTOWORKS,
    displayName: "Ndog",
    email: "ndog@rumahjengkar.com",
    responsibility: "thephotoworks",
  },
  {
    aliases: ["Zaka"],
    brand: BillingBrand.PHOTOHOMESTUDIO,
    displayName: "Zaka",
    email: "zaka@rumahjengkar.com",
    responsibility: "PhotoHomeStudio",
  },
  {
    aliases: ["Nuz", "Nuzulul Lia"],
    brand: BillingBrand.BLISS_BY_PUY,
    displayName: "Nuz",
    email: "nuz@rumahjengkar.com",
    responsibility: "Bliss by Puy",
  },
  {
    aliases: ["Nandha", "Nanda", "Vernandha"],
    brand: BillingBrand.WAJU_ATTIRE,
    displayName: "Nandha",
    email: "nandha@rumahjengkar.com",
    responsibility: "Waju Attire",
  },
] as const;

const managerAssignmentSelect = {
  id: true,
  userId: true,
  brand: true,
  displayName: true,
  activationDate: true,
  isActive: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      employmentStartDate: true,
    },
  },
} satisfies Prisma.SalesMarketingManagerAssignmentSelect;

const managerAttachmentSelect = {
  id: true,
  kind: true,
  status: true,
  reportId: true,
  detailId: true,
  salesDealId: true,
  uploaderUserId: true,
  managerUserId: true,
  brand: true,
  activityDate: true,
  category: true,
  driveFileId: true,
  driveUrl: true,
  fileName: true,
  originalFileName: true,
  mimeType: true,
  fileSize: true,
  failureReason: true,
  deletedAt: true,
  createdAt: true,
} satisfies Prisma.SalesMarketingManagerAttachmentSelect;

const managerReportSelect = {
  id: true,
  assignmentId: true,
  userId: true,
  brand: true,
  reportDate: true,
  status: true,
  note: true,
  scorePercent: true,
  achievedCount: true,
  assessedCategoryCount: true,
  submittedAt: true,
  createdAt: true,
  updatedAt: true,
  assignment: { select: managerAssignmentSelect },
  details: {
    select: {
      id: true,
      reportId: true,
      category: true,
      targetCount: true,
      actualCount: true,
      note: true,
      attachments: {
        where: { deletedAt: null },
        select: managerAttachmentSelect,
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { category: "asc" },
  },
  attachments: {
    where: { deletedAt: null },
    select: managerAttachmentSelect,
    orderBy: { createdAt: "desc" },
  },
} satisfies Prisma.SalesMarketingManagerDailyReportSelect;

const managerSalesDealSelect = {
  id: true,
  assignmentId: true,
  userId: true,
  brand: true,
  dealDate: true,
  clientName: true,
  companyName: true,
  jobType: true,
  contractValue: true,
  contractNumber: true,
  paymentStatus: true,
  amountReceived: true,
  prospectSource: true,
  firstApproachBy: true,
  firstApproachDate: true,
  relatedProspectId: true,
  note: true,
  isComplete: true,
  createdAt: true,
  updatedAt: true,
  assignment: { select: managerAssignmentSelect },
  attachments: {
    where: { deletedAt: null },
    select: managerAttachmentSelect,
    orderBy: { createdAt: "desc" },
  },
} satisfies Prisma.SalesMarketingSalesDealSelect;

export type SalesMarketingManagerAssignmentItem = Prisma.SalesMarketingManagerAssignmentGetPayload<{
  select: typeof managerAssignmentSelect;
}>;
export type SalesMarketingManagerReportItem = Prisma.SalesMarketingManagerDailyReportGetPayload<{
  select: typeof managerReportSelect;
}>;
export type SalesMarketingManagerSalesDealItem = Prisma.SalesMarketingSalesDealGetPayload<{
  select: typeof managerSalesDealSelect;
}>;

export type SalesMarketingManagerCategoryProgress = {
  actual: number;
  category: SalesMarketingManagerKpiCategory;
  excess: number;
  label: string;
  percent: number;
  scorePercent: number;
  status: "Belum tercapai" | "Tercapai" | "Melebihi target";
  target: number;
};

export type SalesMarketingManagerOverviewRow = {
  userId: string;
  name: string;
  brand: BillingBrand;
  brandLabel: string;
  kpiMarketing: number;
  achievedCategories: number;
  approaching: number;
  followUp: number;
  dealCount: number;
  contractValue: number;
  amountReceived: number;
  receivable: number;
  conversionRate: number;
};

export type SalesMarketingManagerData = {
  activationDate: string;
  assignments: SalesMarketingManagerAssignmentItem[];
  canManage: boolean;
  isOperationalManager: boolean;
  isOwner: boolean;
  reports: SalesMarketingManagerReportItem[];
  salesDeals: SalesMarketingManagerSalesDealItem[];
  selectedMonth: number;
  selectedYear: number;
  ownerRows: SalesMarketingManagerOverviewRow[];
  summary: {
    averageMarketingKpi: number;
    completeTargetManagers: number;
    totalApproaching: number;
    totalFollowUp: number;
    dealCount: number;
    totalContractValue: number;
    totalAmountReceived: number;
    totalReceivable: number;
    conversionRate: number;
  };
};

export function parseManagerMonth(value?: string) {
  const month = Number(value);
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : null;
}

export function parseManagerYear(value?: string) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 2020 && year <= 2100 ? year : null;
}

export function isSalesMarketingOperationalManager(user?: { email?: string | null } | null) {
  return user?.email?.toLowerCase() === SALES_MARKETING_OPERATIONAL_MANAGER_EMAIL;
}

export function categoryDriveFolder(category: SalesMarketingManagerKpiCategory) {
  return MANAGER_KPI_TARGET_BY_CATEGORY.get(category)?.driveFolder ?? "Follow Up";
}

export function calculateCategoryProgress(input: {
  actualCount: number;
  category: SalesMarketingManagerKpiCategory;
  targetCount?: number;
}): SalesMarketingManagerCategoryProgress {
  const targetConfig = MANAGER_KPI_TARGET_BY_CATEGORY.get(input.category);
  const target = input.targetCount ?? targetConfig?.target ?? 1;
  const actual = Math.max(input.actualCount, 0);
  const ratio = target > 0 ? actual / target : 0;

  return {
    actual,
    category: input.category,
    excess: Math.max(actual - target, 0),
    label: targetConfig?.label ?? input.category,
    percent: roundNumber(ratio * 100, 2),
    scorePercent: roundNumber(Math.min(ratio, 1) * 100, 2),
    status: actual < target ? "Belum tercapai" : actual === target ? "Tercapai" : "Melebihi target",
    target,
  };
}

export function calculateDailyMarketingScore(details: Array<{
  actualCount: number;
  category: SalesMarketingManagerKpiCategory;
  targetCount?: number;
}>) {
  const rows = MANAGER_KPI_TARGETS.map((target) => {
    const detail = details.find((row) => row.category === target.category);
    return calculateCategoryProgress({
      actualCount: detail?.actualCount ?? 0,
      category: target.category,
      targetCount: detail?.targetCount ?? target.target,
    });
  });
  const assessedRows = rows.filter((row) => row.target > 0);
  const achievedCount = rows.filter((row) => row.actual >= row.target).length;
  const scorePercent = assessedRows.length
    ? roundNumber(assessedRows.reduce((sum, row) => sum + row.scorePercent, 0) / assessedRows.length, 2)
    : 0;

  return {
    achievedCount,
    categoryCount: rows.length,
    rows,
    scorePercent,
  };
}

export function validateSalesDealPayment(input: {
  amountReceived: number;
  contractValue: number;
  paymentStatus: SalesMarketingManagerPaymentStatus;
}) {
  if (input.contractValue < 0 || input.amountReceived < 0) {
    return "Nilai kontrak dan uang diterima tidak boleh negatif.";
  }

  if (input.amountReceived > input.contractValue) {
    return "Uang diterima tidak boleh melebihi nilai kontrak.";
  }

  if (input.paymentStatus === SalesMarketingManagerPaymentStatus.BELUM_DP && input.amountReceived > 0) {
    return "Status Belum DP harus bernilai uang diterima Rp 0.";
  }

  if (input.paymentStatus === SalesMarketingManagerPaymentStatus.LUNAS && input.amountReceived < input.contractValue) {
    return "Status Lunas harus memiliki uang diterima minimal sama dengan nilai kontrak.";
  }

  if (input.paymentStatus === SalesMarketingManagerPaymentStatus.SUDAH_DP && input.amountReceived <= 0) {
    return "Status Sudah DP perlu nilai uang diterima lebih dari Rp 0.";
  }

  return null;
}

export async function getActiveManagerAssignmentForUser(userId: string, brand?: BillingBrand | null) {
  return prisma.salesMarketingManagerAssignment.findFirst({
    where: {
      userId,
      isActive: true,
      ...(brand ? { brand } : {}),
    },
    select: managerAssignmentSelect,
    orderBy: { createdAt: "asc" },
  });
}

export async function getManagerAssignmentsForOwner() {
  return prisma.salesMarketingManagerAssignment.findMany({
    where: {
      isActive: true,
      user: {
        email: { not: SALES_MARKETING_OPERATIONAL_MANAGER_EMAIL },
      },
    },
    select: managerAssignmentSelect,
    orderBy: [{ brand: "asc" }, { createdAt: "asc" }],
  });
}

function buildOwnerRows(input: {
  assignments: SalesMarketingManagerAssignmentItem[];
  deals: SalesMarketingManagerSalesDealItem[];
  reports: SalesMarketingManagerReportItem[];
}): SalesMarketingManagerOverviewRow[] {
  return input.assignments.map((assignment) => {
    const reports = input.reports.filter((row) => row.assignmentId === assignment.id);
    const deals = input.deals.filter((row) => row.assignmentId === assignment.id);
    const score = reports.length
      ? roundNumber(reports.reduce((sum, row) => sum + row.scorePercent, 0) / reports.length, 2)
      : 0;
    const achievedCategories = reports.reduce((sum, row) => sum + row.achievedCount, 0);
    const detailRows = reports.flatMap((row) => row.details);
    const approaching = detailRows
      .filter((row) => row.category === SalesMarketingManagerKpiCategory.APPROACHING)
      .reduce((sum, row) => sum + row.actualCount, 0);
    const followUp = detailRows
      .filter((row) => row.category === SalesMarketingManagerKpiCategory.FOLLOW_UP)
      .reduce((sum, row) => sum + row.actualCount, 0);
    const contractValue = deals.reduce((sum, row) => sum + row.contractValue, 0);
    const amountReceived = deals.reduce((sum, row) => sum + row.amountReceived, 0);

    return {
      achievedCategories,
      amountReceived,
      approaching,
      brand: assignment.brand,
      brandLabel: getBillingBrandLabel(assignment.brand),
      contractValue,
      conversionRate: approaching > 0 ? roundNumber((deals.length / approaching) * 100, 2) : 0,
      dealCount: deals.length,
      followUp,
      kpiMarketing: score,
      name: assignment.displayName || assignment.user.name,
      receivable: Math.max(contractValue - amountReceived, 0),
      userId: assignment.userId,
    };
  });
}

function buildSummary(rows: SalesMarketingManagerOverviewRow[]) {
  const totalApproaching = rows.reduce((sum, row) => sum + row.approaching, 0);
  const dealCount = rows.reduce((sum, row) => sum + row.dealCount, 0);
  const totalContractValue = rows.reduce((sum, row) => sum + row.contractValue, 0);
  const totalAmountReceived = rows.reduce((sum, row) => sum + row.amountReceived, 0);

  return {
    averageMarketingKpi: rows.length
      ? roundNumber(rows.reduce((sum, row) => sum + row.kpiMarketing, 0) / rows.length, 2)
      : 0,
    completeTargetManagers: rows.filter((row) => row.kpiMarketing >= 100).length,
    conversionRate: totalApproaching > 0 ? roundNumber((dealCount / totalApproaching) * 100, 2) : 0,
    dealCount,
    totalAmountReceived,
    totalApproaching,
    totalContractValue,
    totalFollowUp: rows.reduce((sum, row) => sum + row.followUp, 0),
    totalReceivable: Math.max(totalContractValue - totalAmountReceived, 0),
  };
}

export async function getSalesMarketingManagerData(input: {
  month?: string;
  role: UserRole;
  userId: string;
  year?: string;
}): Promise<SalesMarketingManagerData> {
  const { month: currentMonth, year: currentYear } = getAppDateParts(new Date());
  const selectedMonth = parseManagerMonth(input.month) ?? currentMonth;
  const selectedYear = parseManagerYear(input.year) ?? currentYear;
  const { start, end } = getMonthBounds(selectedYear, selectedMonth);
  const isOwner = input.role === UserRole.OWNER;
  const actor = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { email: true },
  });
  const isOperationalManager = !isOwner && isSalesMarketingOperationalManager(actor);
  const rawAssignments = isOwner || isOperationalManager
    ? await getManagerAssignmentsForOwner()
    : await prisma.salesMarketingManagerAssignment.findMany({
        where: { userId: input.userId, isActive: true },
        select: managerAssignmentSelect,
        orderBy: { createdAt: "asc" },
      });
  const assignments = isOperationalManager
    ? rawAssignments.filter((row) => !isSalesMarketingOperationalManager(row.user))
    : rawAssignments;
  const assignmentIds = assignments.map((row) => row.id);

  const [reports, salesDeals] = await Promise.all([
    assignmentIds.length
      ? prisma.salesMarketingManagerDailyReport.findMany({
          where: {
            assignmentId: { in: assignmentIds },
            reportDate: { gte: start, lt: end },
          },
          select: managerReportSelect,
          orderBy: [{ reportDate: "desc" }, { updatedAt: "desc" }],
        })
      : [],
    assignmentIds.length
      ? prisma.salesMarketingSalesDeal.findMany({
          where: {
            assignmentId: { in: assignmentIds },
            dealDate: { gte: start, lt: end },
            deletedAt: null,
          },
          select: managerSalesDealSelect,
          orderBy: [{ dealDate: "desc" }, { updatedAt: "desc" }],
        })
      : [],
  ]);
  const ownerRows = buildOwnerRows({ assignments, deals: salesDeals, reports });

  return {
    activationDate: SALES_MARKETING_MANAGER_ACTIVATION_DATE,
    assignments,
    canManage: assignments.length > 0,
    isOperationalManager,
    isOwner,
    ownerRows,
    reports,
    salesDeals,
    selectedMonth,
    selectedYear,
    summary: buildSummary(ownerRows),
  };
}

export function defaultReportDetails() {
  return MANAGER_KPI_TARGETS.map((target) => ({
    category: target.category,
    targetCount: target.target,
    actualCount: 0,
  }));
}

export function isDateBeforeActivation(date: Date, activationDate = SALES_MARKETING_MANAGER_ACTIVATION_DATE) {
  return formatDateInput(date) < activationDate;
}

export function buildMonthDateKeys(year: number, month: number) {
  const { start, end } = getMonthBounds(year, month);
  const dates: string[] = [];

  for (let date = start; date < end; date = addDays(date, 1)) {
    dates.push(formatDateInput(date));
  }

  return dates;
}
