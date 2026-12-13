import { AddonType, AttendanceOvertimeStatus, AttendanceRuleVersion, Prisma } from "@prisma/client";

import { buildMonthlyOvertimeShadowRows } from "@/lib/attendance-review";
import { isAttendancePayrollV2ActiveForDate } from "@/lib/attendance-v2";
import { calculateOvertimeAmount } from "@/lib/payment-receipts";
import { prisma } from "@/lib/prisma";
import { buildActiveKaryawanWhere } from "@/lib/user-archiving";
import { getInclusiveDateRange } from "@/lib/monitoring-period";
import {
  formatMonthYear,
  getAppDateParts,
  getAppTimeOnDate,
  getMonthBounds,
  roundNumber,
} from "@/lib/utils";
import type { DashboardMonthOption, EmployeeAddonItem, OvertimeItem, OvertimeShadowItem } from "@/types/dashboard";

export const ADDON_TYPE_LABELS: Record<AddonType, string> = {
  TALENT_KONTEN: "Talent Konten",
  MOTRET_TPW: "Motret TPW",
  MOTRET_PHS: "Motret PHS",
  MOTRET_JV: "Motret JV",
  ASSIST_MAKEUP: "Assist Makeup",
  LUAR_KOTA: "Luar Kota",
  MAKEUP_BLISS_TEAM: "Makeup Bliss Team",
  ASSIST_MU_PARTY: "Assist MU Party",
  ASSIST_MU_ENGAGEMENT: "Assist MU Engagement",
  ASSIST_MU_WEDDING: "Assist MU Wedding",
  ASSIST_MU_CLASS: "Assist MU Class",
};

export const ADDON_TYPE_OPTIONS = (Object.entries(ADDON_TYPE_LABELS) as Array<
  [AddonType, string]
>).map(([value, label]) => ({
  value,
  label,
}));

export function getAddonTypeLabel(type: AddonType) {
  return ADDON_TYPE_LABELS[type];
}

export function isEmployeeAddonStorageUnavailable(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2021" || error.code === "P2022";
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    return true;
  }

  if (error instanceof Error) {
    return error.message.includes("EmployeeAddon") || error.message.includes("employeeAddon");
  }

  return false;
}

export function buildRecentMonthOptions(count = 12, anchor = new Date()): DashboardMonthOption[] {
  const { year, month } = getAppDateParts(anchor);
  const options: DashboardMonthOption[] = [];

  for (let index = 0; index < count; index += 1) {
    const totalMonths = year * 12 + (month - 1) - index;
    const optionYear = Math.floor(totalMonths / 12);
    const optionMonth = (totalMonths % 12) + 1;

    options.push({
      key: `${optionYear}-${optionMonth}`,
      label: formatMonthYear(optionMonth, optionYear),
      year: optionYear,
      month: optionMonth,
    });
  }

  return options;
}

export function findMonthOption(
  options: DashboardMonthOption[],
  monthKey?: string | null,
) {
  if (!monthKey) {
    return null;
  }

  return options.find((option) => option.key === monthKey) ?? null;
}

export function calculateOvertimeHours(
  date: Date,
  checkOut: Date | null | undefined,
) {
  if (!checkOut) {
    return 0;
  }

  const qualificationThreshold = getAppTimeOnDate(date, 17, 0, 0);

  if (checkOut.getTime() <= qualificationThreshold.getTime()) {
    return 0;
  }

  const overtimeBase = getAppTimeOnDate(date, 16, 0, 0);
  const diffMs = checkOut.getTime() - overtimeBase.getTime();

  if (diffMs <= 0) {
    return 0;
  }

  return roundNumber(diffMs / (1000 * 60 * 60), 2);
}

export function convertOvertimeMinutesToHours(minutes: number | null | undefined) {
  if (!minutes || minutes <= 0) {
    return 0;
  }

  return roundNumber(minutes / 60, 2);
}

export async function getMonthlyOvertimeSummary(input: {
  year: number;
  month: number;
  userId?: string;
}) {
  const { start, end } = getMonthBounds(input.year, input.month);
  return getPeriodOvertimeSummary({
    startDate: start,
    endDate: addPeriodEndExclusiveBack(end),
    userId: input.userId,
  });
}

function addPeriodEndExclusiveBack(endExclusive: Date) {
  const endDate = new Date(endExclusive);
  endDate.setUTCDate(endDate.getUTCDate() - 1);
  return endDate;
}

export async function getPeriodOvertimeSummary(input: {
  startDate: Date;
  endDate: Date;
  userId?: string;
}) {
  const { start, endExclusive } = getInclusiveDateRange(input);
  const employeeWhere = await buildActiveKaryawanWhere(input.userId);
  const attendanceRows = await prisma.attendance.findMany({
    where: {
      date: {
        gte: start,
        lt: endExclusive,
      },
      overtimeRuleVersion: AttendanceRuleVersion.V2,
      user: employeeWhere,
      OR: [
        {
          overtimeCalculatedMinutes: {
            gt: 0,
          },
        },
        {
          overtimeApprovedMinutes: {
            gt: 0,
          },
        },
        {
          overtimeStatus: {
            in: [
              AttendanceOvertimeStatus.PENDING_REVIEW,
              AttendanceOvertimeStatus.CALCULATED,
              AttendanceOvertimeStatus.CORRECTION_REQUESTED,
              AttendanceOvertimeStatus.APPROVED,
              AttendanceOvertimeStatus.PARTIALLY_APPROVED,
              AttendanceOvertimeStatus.REJECTED,
            ],
          },
        },
      ],
    },
    select: {
      id: true,
      userId: true,
      date: true,
      checkIn: true,
      checkOut: true,
      overtimeCalculatedMinutes: true,
      overtimeApprovedMinutes: true,
      overtimeStatus: true,
      overtimeReviewedAt: true,
      overtimeWorkBrand: true,
      overtimeReviewedBy: {
        select: {
          name: true,
        },
      },
      paymentReceiptItem: {
        select: {
          receiptId: true,
        },
      },
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
    orderBy: [{ date: "desc" }, { user: { name: "asc" } }],
  });

  const rowsWithHours = attendanceRows.map((row) => {
    const isApproved =
      row.overtimeStatus === AttendanceOvertimeStatus.APPROVED ||
      row.overtimeStatus === AttendanceOvertimeStatus.PARTIALLY_APPROVED;

    return {
      attendanceId: row.id,
      userId: row.userId,
      name: row.user.name,
      email: row.user.email,
      date: row.date,
      checkIn: row.checkIn,
      checkOut: row.checkOut,
      potentialOvertimeHours: convertOvertimeMinutesToHours(row.overtimeCalculatedMinutes),
      overtimeHours: isApproved ? convertOvertimeMinutesToHours(row.overtimeApprovedMinutes) : 0,
      overtimeStatus: row.overtimeStatus,
      overtimeReviewedAt: row.overtimeReviewedAt,
      overtimeReviewerName: row.overtimeReviewedBy?.name ?? null,
      overtimeWorkBrand: row.overtimeWorkBrand,
      isPaid: !!row.paymentReceiptItem,
    };
  });

  const monthlyTotals = rowsWithHours.reduce<Map<string, number>>((map, row) => {
    map.set(row.userId, roundNumber((map.get(row.userId) ?? 0) + row.overtimeHours, 2));
    return map;
  }, new Map());

  const rows: OvertimeItem[] = rowsWithHours.map((row) => ({
    ...row,
    monthTotalHours: monthlyTotals.get(row.userId) ?? row.overtimeHours,
  }));

  return {
    rows,
    totalHours: roundNumber(rows.reduce((sum, row) => sum + row.overtimeHours, 0), 2),
    totalAmount: rows.reduce((sum, row) => sum + calculateOvertimeAmount(Math.round(row.overtimeHours * 60)), 0),
  };
}

export async function getMonthlyApprovedOvertimeSummary(input: {
  year: number;
  month: number;
  userId?: string;
}) {
  const { start, end } = getMonthBounds(input.year, input.month);
  return getPeriodApprovedOvertimeSummary({
    startDate: start,
    endDate: addPeriodEndExclusiveBack(end),
    userId: input.userId,
  });
}

export async function getPeriodApprovedOvertimeSummary(input: {
  startDate: Date;
  endDate: Date;
  userId?: string;
}) {
  const { start, endExclusive } = getInclusiveDateRange(input);
  const employeeWhere = await buildActiveKaryawanWhere(input.userId);
  const attendanceRows = await prisma.attendance.findMany({
    where: {
      date: {
        gte: start,
        lt: endExclusive,
      },
      overtimeRuleVersion: AttendanceRuleVersion.V2,
      overtimeStatus: {
        in: [
          AttendanceOvertimeStatus.APPROVED,
          AttendanceOvertimeStatus.PARTIALLY_APPROVED,
        ],
      },
      overtimeApprovedMinutes: {
        gt: 0,
      },
      user: employeeWhere,
    },
    select: {
      id: true,
      userId: true,
      date: true,
      checkIn: true,
      administrativeCheckOutAt: true,
      checkOut: true,
      overtimeCalculatedMinutes: true,
      overtimeApprovedMinutes: true,
      overtimeStatus: true,
      overtimeReviewedAt: true,
      overtimeWorkBrand: true,
      overtimeReviewedBy: {
        select: {
          name: true,
        },
      },
      paymentReceiptItem: {
        select: {
          receiptId: true,
        },
      },
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
    orderBy: [{ date: "desc" }, { user: { name: "asc" } }],
  });

  const rowsWithHours = attendanceRows.map((row) => ({
    attendanceId: row.id,
    userId: row.userId,
    name: row.user.name,
    email: row.user.email,
    date: row.date,
    checkIn: row.checkIn,
    checkOut: row.checkOut,
    potentialOvertimeHours: convertOvertimeMinutesToHours(row.overtimeCalculatedMinutes),
    overtimeHours: convertOvertimeMinutesToHours(row.overtimeApprovedMinutes),
    overtimeStatus: row.overtimeStatus,
    overtimeReviewedAt: row.overtimeReviewedAt,
    overtimeReviewerName: row.overtimeReviewedBy?.name ?? null,
    overtimeWorkBrand: row.overtimeWorkBrand,
    isPaid: !!row.paymentReceiptItem,
  }));

  const monthlyTotals = rowsWithHours.reduce<Map<string, number>>((map, row) => {
    map.set(row.userId, roundNumber((map.get(row.userId) ?? 0) + row.overtimeHours, 2));
    return map;
  }, new Map());

  const rows: OvertimeItem[] = rowsWithHours.map((row) => ({
    ...row,
    monthTotalHours: monthlyTotals.get(row.userId) ?? row.overtimeHours,
  }));

  return {
    rows,
    totalHours: roundNumber(rows.reduce((sum, row) => sum + row.overtimeHours, 0), 2),
    totalAmount: rows.reduce((sum, row) => sum + calculateOvertimeAmount(Math.round(row.overtimeHours * 60)), 0),
  };
}

export async function getMonthlyPayrollOvertimeSummary(input: {
  year: number;
  month: number;
  userId?: string;
  onlyUnpaid?: boolean;
}) {
  const { start, end } = getMonthBounds(input.year, input.month);
  const employeeWhere = await buildActiveKaryawanWhere(input.userId);
  const attendanceRows = await prisma.attendance.findMany({
    where: {
      date: {
        gte: start,
        lt: end,
      },
      user: employeeWhere,
      ...(input.onlyUnpaid ? { paymentReceiptItem: null } : {}),
      OR: [
        {
          checkOut: {
            not: null,
          },
        },
        {
          overtimeApprovedMinutes: {
            gt: 0,
          },
        },
      ],
    },
    select: {
      id: true,
      userId: true,
      date: true,
      checkOut: true,
      administrativeCheckOutAt: true,
      overtimeCalculatedMinutes: true,
      overtimeApprovedMinutes: true,
      overtimeRuleVersion: true,
      overtimeStatus: true,
      overtimeReviewedAt: true,
      overtimeWorkBrand: true,
      overtimeReviewedBy: {
        select: {
          name: true,
        },
      },
      paymentReceiptItem: {
        select: {
          receiptId: true,
        },
      },
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
    orderBy: [{ date: "desc" }, { user: { name: "asc" } }],
  });

  const rowsWithHours = attendanceRows
    .map((row) => {
      const useApprovedV2 = isAttendancePayrollV2ActiveForDate(row.date);
      const isApprovedV2 =
        (row.overtimeStatus === AttendanceOvertimeStatus.APPROVED ||
          row.overtimeStatus === AttendanceOvertimeStatus.PARTIALLY_APPROVED);

      const overtimeHours = useApprovedV2
        ? isApprovedV2
          ? convertOvertimeMinutesToHours(row.overtimeApprovedMinutes)
          : 0
        : calculateOvertimeHours(row.date, row.checkOut);

      return {
        attendanceId: row.id,
        userId: row.userId,
        name: row.user.name,
        email: row.user.email,
        date: row.date,
        checkIn: null,
        checkOut: row.checkOut,
        potentialOvertimeHours: convertOvertimeMinutesToHours(row.overtimeCalculatedMinutes),
        overtimeHours,
        overtimeStatus: row.overtimeStatus,
        overtimeReviewedAt: row.overtimeReviewedAt,
        overtimeReviewerName: row.overtimeReviewedBy?.name ?? null,
        overtimeWorkBrand: row.overtimeWorkBrand,
        isPaid: !!row.paymentReceiptItem,
      };
    })
    .filter((row) => row.overtimeHours > 0);

  const monthlyTotals = rowsWithHours.reduce<Map<string, number>>((map, row) => {
    map.set(row.userId, roundNumber((map.get(row.userId) ?? 0) + row.overtimeHours, 2));
    return map;
  }, new Map());

  const rows: OvertimeItem[] = rowsWithHours.map((row) => ({
    ...row,
    monthTotalHours: monthlyTotals.get(row.userId) ?? row.overtimeHours,
  }));

  return {
    rows,
    totalHours: roundNumber(rows.reduce((sum, row) => sum + row.overtimeHours, 0), 2),
    totalAmount: rows.reduce((sum, row) => sum + calculateOvertimeAmount(Math.round(row.overtimeHours * 60)), 0),
  };
}

export async function getMonthlyOvertimeShadowSummary(input: {
  year: number;
  month: number;
  userId?: string;
  startDate?: Date;
  endDate?: Date;
}) {
  const rows = await buildMonthlyOvertimeShadowRows(input);

  return {
    rows: rows as OvertimeShadowItem[],
    totalLegacyHours: roundNumber(
      rows.reduce((sum, row) => sum + convertOvertimeMinutesToHours(row.legacyMinutes), 0),
      2,
    ),
    totalCalculatedHours: roundNumber(
      rows.reduce((sum, row) => sum + convertOvertimeMinutesToHours(row.calculatedMinutes), 0),
      2,
    ),
    totalApprovedHours: roundNumber(
      rows.reduce((sum, row) => sum + convertOvertimeMinutesToHours(row.approvedMinutes), 0),
      2,
    ),
    differingRowsCount: rows.filter((row) => row.deltaMinutes !== 0).length,
  };
}

export async function getMonthlyAddonSummary(input: {
  year: number;
  month: number;
  userId?: string;
}) {
  const { start, end } = getMonthBounds(input.year, input.month);
  const employeeWhere = await buildActiveKaryawanWhere(input.userId);
  let addonRows: Array<{
    id: string;
    userId: string;
    addonDate: Date;
    addonType: AddonType;
    addonQuantity: number;
    note: string | null;
    createdAt: Date;
    updatedAt: Date;
    user: {
      name: string;
      email: string;
    };
  }> = [];

  try {
    addonRows = await prisma.employeeAddon.findMany({
      where: {
        addonDate: {
          gte: start,
          lt: end,
        },
        user: employeeWhere,
      },
      select: {
        id: true,
        userId: true,
        addonDate: true,
        addonType: true,
        addonQuantity: true,
        note: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
      orderBy: [{ addonDate: "desc" }, { createdAt: "desc" }, { user: { name: "asc" } }],
    });
  } catch (error) {
    if (!isEmployeeAddonStorageUnavailable(error)) {
      throw error;
    }

    console.warn("[employee-addon] storage unavailable, returning empty summary");
  }

  const monthlyTotals = addonRows.reduce<Map<string, number>>((map, row) => {
    map.set(row.userId, (map.get(row.userId) ?? 0) + row.addonQuantity);
    return map;
  }, new Map());

  const rows: EmployeeAddonItem[] = addonRows.map((row) => ({
    id: row.id,
    userId: row.userId,
    name: row.user.name,
    email: row.user.email,
    addonDate: row.addonDate,
    addonType: row.addonType,
    addonTypeLabel: getAddonTypeLabel(row.addonType),
    addonQuantity: row.addonQuantity,
    note: row.note,
    monthTotalQuantity: monthlyTotals.get(row.userId) ?? row.addonQuantity,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));

  return {
    rows,
    totalQuantity: rows.reduce((sum, row) => sum + row.addonQuantity, 0),
  };
}
