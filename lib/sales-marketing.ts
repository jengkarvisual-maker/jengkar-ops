import {
  BillingBrand,
  CommunicationChannel,
  MarketingActivityResult,
  MarketingActivityType,
  ProspectCategory,
  ProspectStatus,
  SalesActivityType,
  SalesMarketingReportStatus,
  SalesTransactionStatus,
  UserRole,
} from "@prisma/client";

import { getBillingBrandLabel } from "@/lib/billing-submissions";
import { prisma } from "@/lib/prisma";
import { getSalesMarketingManagerData } from "@/lib/sales-marketing-kpi";
import {
  addDays,
  formatCurrency,
  formatDate,
  formatDateInput,
  formatMonthYear,
  getAppDateParts,
  getMonthBounds,
  startOfDay,
} from "@/lib/utils";
import type {
  SalesMarketingChartSegment,
  SalesMarketingDailyChartRow,
  SalesMarketingEmployeeData,
  SalesMarketingOwnerData,
  SalesMarketingTeamContributionRow,
} from "@/types/dashboard";

export const SALES_MARKETING_DRIVE_FOLDER_URL =
  process.env.SALES_MARKETING_DRIVE_FOLDER_URL || "https://drive.google.com/";

export const MARKETING_ACTIVITY_LABELS: Record<MarketingActivityType, string> = {
  CONTENT_POSTING: "Posting konten",
  CONTENT_REVISI: "Revisi konten",
  DM_OUTREACH: "DM/outreach",
  BROADCAST: "Broadcast",
  FOLLOW_UP: "Follow up",
  MEETING: "Meeting",
  OTHER: "Lainnya",
};

export const MARKETING_RESULT_LABELS: Record<MarketingActivityResult, string> = {
  DRAFT: "Draft",
  DONE: "Selesai",
  NEED_FOLLOW_UP: "Perlu follow up",
  NO_RESPONSE: "Belum ada respon",
  CONVERTED_TO_PROSPECT: "Jadi prospek",
};

export const PROSPECT_CATEGORY_LABELS: Record<ProspectCategory, string> = {
  WARM_LEAD: "Warm lead",
  COLD_LEAD: "Cold lead",
  REPEAT_CLIENT: "Repeat client",
  PARTNER: "Partner",
  OTHER: "Lainnya",
};

export const COMMUNICATION_CHANNEL_LABELS: Record<CommunicationChannel, string> = {
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram",
  TELEGRAM: "Telegram",
  EMAIL: "Email",
  PHONE: "Telepon",
  OFFLINE: "Offline",
  OTHER: "Lainnya",
};

export const PROSPECT_STATUS_LABELS: Record<ProspectStatus, string> = {
  NEW: "Baru",
  CONTACTED: "Sudah dihubungi",
  FOLLOW_UP: "Follow up",
  OFFER_SENT: "Penawaran terkirim",
  WON: "Deal",
  LOST: "Tidak jadi",
  INACTIVE: "Tidak aktif",
};

export const SALES_ACTIVITY_LABELS: Record<SalesActivityType, string> = {
  PROSPECTING: "Prospecting",
  FOLLOW_UP: "Follow up",
  MEETING: "Meeting",
  OFFER: "Penawaran",
  DP: "DP",
  PELUNASAN: "Pelunasan",
  CLOSING: "Closing",
  OTHER: "Lainnya",
};

export const SALES_TRANSACTION_STATUS_LABELS: Record<SalesTransactionStatus, string> = {
  DRAFT: "Draft",
  WAITING_DP: "Menunggu DP",
  DP_RECEIVED: "DP diterima",
  WAITING_FULL_PAYMENT: "Menunggu pelunasan",
  PAID: "Lunas",
  CANCELED: "Batal",
};

export const REPORT_STATUS_LABELS: Record<SalesMarketingReportStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Diajukan",
  REVIEWED: "Direview",
  REVISION_REQUESTED: "Perlu revisi",
};

export const SALES_MARKETING_BRANDS = Object.values(BillingBrand).map((value) => ({
  value,
  label: getBillingBrandLabel(value),
}));

export const MARKETING_ACTIVITY_COLORS: Record<MarketingActivityType, string> = {
  CONTENT_POSTING: "#111827",
  CONTENT_REVISI: "#7c3aed",
  DM_OUTREACH: "#2563eb",
  BROADCAST: "#0891b2",
  FOLLOW_UP: "#16a34a",
  MEETING: "#f59e0b",
  OTHER: "#6b7280",
};

export const SALES_ACTIVITY_COLORS: Partial<Record<SalesActivityType, string>> = {
  OFFER: "#2563eb",
  DP: "#16a34a",
  PELUNASAN: "#0f766e",
  CLOSING: "#f59e0b",
};

const SALES_MARKETING_PRIORITY_NAMES = [
  "Cepi",
  "Nuzulul Lia",
  "Naila Salma",
  "Ilham Nasruddin",
];

export function isDriveUrl(value: string | null | undefined) {
  if (!value) return true;

  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "drive.google.com";
  } catch {
    return false;
  }
}

export async function hasSalesMarketingAccess(userId: string, role: UserRole) {
  if (role === UserRole.OWNER) return true;

  const [permission, managerAssignment] = await Promise.all([
    prisma.salesMarketingPermission.findUnique({
      where: { userId },
      select: { revokedAt: true },
    }),
    prisma.salesMarketingManagerAssignment.findFirst({
      where: { userId, isActive: true },
      select: { id: true },
    }),
  ]);

  return Boolean((permission && !permission.revokedAt) || managerAssignment);
}

function dateRange(daysBack = 30) {
  const end = startOfDay(addDays(new Date(), 1));
  const start = startOfDay(addDays(end, -daysBack));

  return { start, end };
}

function parseMonthFilter(value?: string) {
  const month = Number(value);
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : null;
}

function parseYearFilter(value?: string) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 2020 && year <= 2100 ? year : null;
}

function monthDays(year: number, month: number) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length: lastDay }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1, index + 1));
    return {
      date,
      key: formatDateInput(date),
      label: date.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        timeZone: "Asia/Jakarta",
      }),
    };
  });
}

function sortSalesMarketingPermissions<T extends { user: { name: string } }>(rows: T[]) {
  return [...rows].sort((a, b) => {
    const aPriority = SALES_MARKETING_PRIORITY_NAMES.indexOf(a.user.name);
    const bPriority = SALES_MARKETING_PRIORITY_NAMES.indexOf(b.user.name);

    if (aPriority !== -1 || bPriority !== -1) {
      return (aPriority === -1 ? 999 : aPriority) - (bPriority === -1 ? 999 : bPriority);
    }

    return a.user.name.localeCompare(b.user.name, "id-ID");
  });
}

function buildAvailableYears(input: {
  currentYear: number;
  minActivityDate?: Date | null;
  minTransactionDate?: Date | null;
}) {
  const years = [input.currentYear];
  const minDates = [input.minActivityDate, input.minTransactionDate].filter(Boolean) as Date[];
  const minYear = minDates.length
    ? Math.min(...minDates.map((date) => getAppDateParts(date).year))
    : input.currentYear;

  for (let year = minYear; year <= input.currentYear + 1; year += 1) {
    years.push(year);
  }

  return Array.from(new Set(years)).sort((a, b) => b - a);
}

function buildMarketingChartRows(input: {
  year: number;
  month: number;
  employeeName: string;
  activities: SalesMarketingEmployeeData["activities"];
}): SalesMarketingDailyChartRow[] {
  return monthDays(input.year, input.month).map((day) => {
    const rows = input.activities.filter((row) => formatDateInput(row.activityDate) === day.key);
    const segments: SalesMarketingChartSegment[] = Object.values(MarketingActivityType).map((activityType) => {
      const typeRows = rows.filter((row) => row.activityType === activityType);
      const value = typeRows.reduce((sum, row) => sum + row.activityCount, 0);
      const results = Array.from(new Set(typeRows.map((row) => MARKETING_RESULT_LABELS[row.result]))).join(", ") || "-";

      return {
        key: activityType,
        label: MARKETING_ACTIVITY_LABELS[activityType],
        value,
        color: MARKETING_ACTIVITY_COLORS[activityType],
        tooltip: `${formatDate(day.date)}\n${input.employeeName}\n${MARKETING_ACTIVITY_LABELS[activityType]}\n${value} aktivitas\nHasil: ${results}`,
      };
    }).filter((segment) => segment.value > 0);

    return {
      dateKey: day.key,
      label: day.label,
      total: segments.reduce((sum, segment) => sum + segment.value, 0),
      segments,
    };
  });
}

function isPipelineTransaction(activityType: SalesActivityType) {
  return activityType === SalesActivityType.OFFER || activityType === SalesActivityType.CLOSING;
}

function isReceivedTransaction(activityType: SalesActivityType) {
  return activityType === SalesActivityType.DP || activityType === SalesActivityType.PELUNASAN;
}

function salesSegmentValue(row: SalesMarketingEmployeeData["transactions"][number]) {
  if (row.activityType === SalesActivityType.OFFER || row.activityType === SalesActivityType.CLOSING) {
    return row.totalProjectValue || row.amount;
  }

  if (isReceivedTransaction(row.activityType)) {
    return row.amount;
  }

  return 0;
}

function buildSalesChartRows(input: {
  year: number;
  month: number;
  employeeName: string;
  transactions: SalesMarketingEmployeeData["transactions"];
}): SalesMarketingDailyChartRow[] {
  const chartTypes = [SalesActivityType.OFFER, SalesActivityType.DP, SalesActivityType.PELUNASAN, SalesActivityType.CLOSING];

  return monthDays(input.year, input.month).map((day) => {
    const rows = input.transactions.filter((row) => formatDateInput(row.transactionDate) === day.key);
    const segments: SalesMarketingChartSegment[] = chartTypes.map((activityType) => {
      const typeRows = rows.filter((row) => row.activityType === activityType);
      const value = typeRows.reduce((sum, row) => sum + salesSegmentValue(row), 0);
      const details = typeRows
        .slice(0, 4)
        .map((row) => `${row.clientName} - ${row.projectName}: ${formatCurrency(salesSegmentValue(row))}`)
        .join("\n") || "-";

      return {
        key: activityType,
        label: SALES_ACTIVITY_LABELS[activityType],
        value,
        color: SALES_ACTIVITY_COLORS[activityType] ?? "#6b7280",
        tooltip: `${formatDate(day.date)}\n${input.employeeName}\n${SALES_ACTIVITY_LABELS[activityType]}\n${details}`,
      };
    }).filter((segment) => segment.value > 0);

    return {
      dateKey: day.key,
      label: day.label,
      total: segments.reduce((sum, segment) => sum + segment.value, 0),
      segments,
    };
  });
}

function buildTeamContributionRows(input: {
  permissions: SalesMarketingOwnerData["permissions"];
  selectedUserId: string | null;
  activities: SalesMarketingEmployeeData["activities"];
  transactions: SalesMarketingEmployeeData["transactions"];
}): SalesMarketingTeamContributionRow[] {
  return input.permissions.map((permission) => {
    const marketingActivities = input.activities
      .filter((row) => row.userId === permission.userId)
      .reduce((sum, row) => sum + row.activityCount, 0);
    const transactions = input.transactions.filter((row) => row.userId === permission.userId).length;

    return {
      userId: permission.userId,
      name: permission.user.name,
      marketingActivities,
      transactions,
      total: marketingActivities + transactions,
      highlighted: permission.userId === input.selectedUserId,
    };
  });
}

const permissionUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  employmentStartDate: true,
};

const activitySelect = {
  id: true,
  userId: true,
  activityDate: true,
  activityTime: true,
  brand: true,
  activityType: true,
  activityCount: true,
  responseCount: true,
  prospectCount: true,
  result: true,
  description: true,
  evidenceUrl: true,
  evidenceDriveFileId: true,
  evidenceDriveUrl: true,
  evidenceFileName: true,
  evidenceMimeType: true,
  evidenceFileSize: true,
  evidenceUploadedAt: true,
  reportStatus: true,
  ownerNote: true,
  createdAt: true,
  user: {
    select: {
      name: true,
      email: true,
    },
  },
} as const;

const prospectSelect = {
  id: true,
  ownerUserId: true,
  clientName: true,
  companyName: true,
  category: true,
  offeredBrand: true,
  contactPerson: true,
  contactChannel: true,
  contactValue: true,
  firstContactedAt: true,
  nextFollowUpAt: true,
  status: true,
  estimatedProjectValue: true,
  notes: true,
  evidenceUrl: true,
  evidenceDriveFileId: true,
  evidenceDriveUrl: true,
  evidenceFileName: true,
  evidenceMimeType: true,
  evidenceFileSize: true,
  evidenceUploadedAt: true,
  createdAt: true,
  owner: {
    select: {
      name: true,
      email: true,
    },
  },
} as const;

const transactionSelect = {
  id: true,
  userId: true,
  transactionDate: true,
  clientName: true,
  companyName: true,
  projectName: true,
  brand: true,
  activityType: true,
  documentNumber: true,
  totalProjectValue: true,
  amount: true,
  paymentMethod: true,
  status: true,
  note: true,
  evidenceUrl: true,
  evidenceDriveFileId: true,
  evidenceDriveUrl: true,
  evidenceFileName: true,
  evidenceMimeType: true,
  evidenceFileSize: true,
  evidenceUploadedAt: true,
  reportStatus: true,
  ownerNote: true,
  createdAt: true,
  user: {
    select: {
      name: true,
      email: true,
    },
  },
} as const;

export async function getSalesMarketingEmployeeData(userId: string): Promise<SalesMarketingEmployeeData> {
  const { start, end } = dateRange(30);

  const [permission, activities, prospects, transactions, managerKpi] = await Promise.all([
    prisma.salesMarketingPermission.findUnique({
      where: { userId },
      select: { revokedAt: true },
    }),
    prisma.salesMarketingActivity.findMany({
      where: {
        userId,
        deletedAt: null,
        activityDate: { gte: start, lt: end },
      },
      select: activitySelect,
      orderBy: [{ activityDate: "desc" }, { createdAt: "desc" }],
      take: 30,
    }),
    prisma.salesMarketingProspect.findMany({
      where: {
        ownerUserId: userId,
        deletedAt: null,
      },
      select: prospectSelect,
      orderBy: [{ nextFollowUpAt: "asc" }, { createdAt: "desc" }],
      take: 20,
    }),
    prisma.salesMarketingTransaction.findMany({
      where: {
        userId,
        deletedAt: null,
        transactionDate: { gte: start, lt: end },
      },
      select: transactionSelect,
      orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }],
      take: 30,
    }),
    getSalesMarketingManagerData({
      role: UserRole.KARYAWAN,
      userId,
    }),
  ]);

  const submittedActivities = activities.length;
  const submittedTransactions = transactions.length;
  const revenue = transactions.reduce((sum, row) => sum + row.amount, 0);
  const followUps = prospects.filter((row) => row.nextFollowUpAt && row.status !== "WON" && row.status !== "LOST");

  return {
    canAccess: Boolean(permission && !permission.revokedAt),
    driveFolderUrl: SALES_MARKETING_DRIVE_FOLDER_URL,
    managerKpi,
    periodStart: formatDateInput(start),
    periodEnd: formatDateInput(addDays(end, -1)),
    activities,
    prospects,
    transactions,
    summary: {
      marketingActivities: activities.reduce((sum, row) => sum + row.activityCount, 0),
      prospects: prospects.length,
      followUps: followUps.length,
      transactions: transactions.length,
      submittedReports: submittedActivities + submittedTransactions,
      revenue,
    },
  };
}

export async function getSalesMarketingOwnerData(input?: {
  selectedUserId?: string;
  selectedMonth?: string;
  selectedYear?: string;
}): Promise<SalesMarketingOwnerData> {
  const { month: currentMonth, year: currentYear } = getAppDateParts(new Date());
  const selectedMonth = parseMonthFilter(input?.selectedMonth) ?? currentMonth;
  const selectedYear = parseYearFilter(input?.selectedYear) ?? currentYear;
  const { start, end } = getMonthBounds(selectedYear, selectedMonth);

  const [rawPermissions, employees, activities, prospects, transactions, minActivity, minTransaction, managerKpi] = await Promise.all([
    prisma.salesMarketingPermission.findMany({
      where: { revokedAt: null },
      select: {
        userId: true,
        role: true,
        user: { select: permissionUserSelect },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findMany({
      where: { role: UserRole.KARYAWAN, isActive: true },
      select: permissionUserSelect,
      orderBy: { name: "asc" },
    }),
    prisma.salesMarketingActivity.findMany({
      where: {
        deletedAt: null,
        activityDate: { gte: start, lt: end },
      },
      select: activitySelect,
      orderBy: [{ activityDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.salesMarketingProspect.findMany({
      where: {
        deletedAt: null,
        OR: [
          { createdAt: { gte: start, lt: end } },
          { firstContactedAt: { gte: start, lt: end } },
          { nextFollowUpAt: { gte: start, lt: end } },
        ],
      },
      select: prospectSelect,
      orderBy: [{ nextFollowUpAt: "asc" }, { createdAt: "desc" }],
    }),
    prisma.salesMarketingTransaction.findMany({
      where: {
        deletedAt: null,
        transactionDate: { gte: start, lt: end },
      },
      select: transactionSelect,
      orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.salesMarketingActivity.aggregate({
      where: { deletedAt: null },
      _min: { activityDate: true },
    }),
    prisma.salesMarketingTransaction.aggregate({
      where: { deletedAt: null },
      _min: { transactionDate: true },
    }),
    getSalesMarketingManagerData({
      month: input?.selectedMonth,
      role: UserRole.OWNER,
      userId: "owner",
      year: input?.selectedYear,
    }),
  ]);

  const permissions = sortSalesMarketingPermissions(rawPermissions);
  const permissionIds = new Set(permissions.map((row) => row.userId));
  const managerUserIds = new Set(managerKpi.assignments.map((assignment) => assignment.userId));
  const requestedUserId = input?.selectedUserId && (managerUserIds.has(input.selectedUserId) || permissionIds.has(input.selectedUserId))
    ? input.selectedUserId
    : null;
  const selectedUserId = requestedUserId ?? managerKpi.assignments[0]?.userId ?? permissions[0]?.userId ?? null;
  const selectedPermission = permissions.find((row) => row.userId === selectedUserId) ?? permissions[0] ?? null;
  const selectedManager = managerKpi.assignments.find((row) => row.userId === selectedUserId) ?? null;
  const selectedEmployeeName = selectedManager?.user.name ?? selectedPermission?.user.name ?? "Tim Sales & Marketing";
  const selectedActivities = selectedUserId ? activities.filter((row) => row.userId === selectedUserId) : activities;
  const selectedProspects = selectedUserId ? prospects.filter((row) => row.ownerUserId === selectedUserId) : prospects;
  const selectedTransactions = selectedUserId ? transactions.filter((row) => row.userId === selectedUserId) : transactions;
  const submittedReports =
    selectedActivities.length +
    selectedTransactions.length;
  const pipeline = selectedTransactions
    .filter((row) => isPipelineTransaction(row.activityType))
    .reduce((sum, row) => sum + salesSegmentValue(row), 0);
  const revenue = selectedTransactions
    .filter((row) => isReceivedTransaction(row.activityType))
    .reduce((sum, row) => sum + row.amount, 0);
  const followUps = selectedProspects.filter((row) => row.nextFollowUpAt && row.status !== "WON" && row.status !== "LOST");
  const conversionBase = selectedProspects.length || 1;
  const wonCount = selectedProspects.filter((row) => row.status === "WON").length;
  const typedPermissions = permissions.map((row) => ({
    userId: row.userId,
    role: row.role,
    user: row.user,
  }));

  return {
    canAccess: true,
    driveFolderUrl: SALES_MARKETING_DRIVE_FOLDER_URL,
    managerKpi,
    periodStart: formatDateInput(start),
    periodEnd: formatDateInput(addDays(end, -1)),
    permissions: typedPermissions,
    employees: employees.map((row) => ({
      ...row,
      hasSalesMarketingAccess: permissionIds.has(row.id),
    })),
    activities: selectedActivities,
    prospects: selectedProspects,
    transactions: selectedTransactions,
    followUps,
    selectedUserId,
    selectedMonth,
    selectedYear,
    monthLabel: formatMonthYear(selectedMonth, selectedYear),
    availableYears: buildAvailableYears({
      currentYear,
      minActivityDate: minActivity._min.activityDate,
      minTransactionDate: minTransaction._min.transactionDate,
    }),
    charts: {
      marketing: buildMarketingChartRows({
        year: selectedYear,
        month: selectedMonth,
        employeeName: selectedEmployeeName,
        activities: selectedActivities,
      }),
      sales: buildSalesChartRows({
        year: selectedYear,
        month: selectedMonth,
        employeeName: selectedEmployeeName,
        transactions: selectedTransactions,
      }),
      teamContribution: buildTeamContributionRows({
        permissions: typedPermissions,
        selectedUserId,
        activities,
        transactions,
      }),
    },
    summary: {
      activeTeam: permissionIds.size,
      marketingActivities: selectedActivities.reduce((sum, row) => sum + row.activityCount, 0),
      prospects: selectedProspects.length,
      followUps: followUps.length,
      transactions: selectedTransactions.length,
      submittedReports,
      revenue,
      conversionRate: Math.round((wonCount / conversionBase) * 100),
      pipeline,
      receivedRevenue: revenue,
    },
  };
}
