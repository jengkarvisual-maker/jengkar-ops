import { AttendanceStatus, PayScheme, UserRole } from "@prisma/client";

import {
  canRequestMissingCheckoutCorrection,
  formatAttendanceRuleDate,
  getAttendanceRuleConfig,
  getCorrectionDeadlineForAttendance,
} from "@/lib/attendance-v2";
import {
  getAttendanceReviewSummary,
  getAttendanceVerificationRows,
  getEmployeeAttendanceCorrectionRequests,
} from "@/lib/attendance-review";
import { EXCLUDED_OPERATIONAL_EMAILS } from "@/lib/constants";
import { getMonthlyEarningSummary } from "@/lib/compensation";
import { resolveMonitoringPeriod } from "@/lib/monitoring-period";
import { prisma } from "@/lib/prisma";
import { buildActiveKaryawanWhere } from "@/lib/user-archiving";
import { getOwnerSlipGajiData } from "@/lib/slip-gaji";
import { getPlannerCalendarItems } from "@/lib/planner-sync";
import {
  getSalesMarketingEmployeeData,
  getSalesMarketingOwnerData,
} from "@/lib/sales-marketing";
import {
  buildRecentMonthOptions,
  getMonthlyAddonSummary,
  getMonthlyOvertimeSummary,
  getPeriodOvertimeSummary,
} from "@/lib/work-tracking";
import {
  addDays,
  calculateIndividualBonus,
  formatDateInput,
  formatMonthYear,
  getAppDateParts,
  getKpiNarrative,
  resolveAttendanceStatus,
  startOfDay,
} from "@/lib/utils";
import {
  buildWorkdayDateKey,
  getWorkdayOverrideForDate,
  getWorkdayOverrideLabel,
  getWorkdayOverrideMapForDates,
  resolveWorkdaySchedule,
  type WorkdayOverrideRow,
} from "@/lib/workday-overrides";
import type {
  AdminDashboardData,
  AttendanceItem,
  AttendanceCorrectionRequestItem,
  AttendanceVerificationItem,
  BonusSimulationItem,
  DashboardMonthOption,
  EmployeeDashboardData,
  EmployeeStopCardItem,
  KpiTrendSeriesItem,
  LockedKpiSelection,
  LockedKpiMonthItem,
  MonthlyKpiItem,
  OwnerDashboardTab,
  OwnerStopCardItem,
  OwnerDashboardData,
  ProgressItem,
  YearlyKpiItem,
} from "@/types/dashboard";

const attendanceRowSelect = {
  id: true,
  userId: true,
  date: true,
  status: true,
  checkIn: true,
  checkOut: true,
  administrativeCheckOutAt: true,
  arrivalStatus: true,
  departureStatus: true,
  overtimeRuleVersion: true,
  overtimeMorningCalculatedMinutes: true,
  overtimeEveningCalculatedMinutes: true,
  overtimeCalculatedMinutes: true,
  overtimeApprovedMinutes: true,
  overtimeStatus: true,
  systemClosedAt: true,
  overtimeReviewedAt: true,
  overtimeReviewerNote: true,
  attendancePayValue: true,
  attendancePayValueUpdatedAt: true,
  overtimeReviewedBy: {
    select: {
      name: true,
    },
  },
  user: {
    select: {
      name: true,
      email: true,
    },
  },
} as const;

const progressRowSelect = {
  id: true,
  pekerjaan: true,
  detail: true,
  userId: true,
  targetSelesai: true,
  tanggalMulai: true,
  tanggalSelesai: true,
  tanggalRevisi: true,
  revisiDone: true,
  closing: true,
  isDone: true,
  canceledAt: true,
  createdAt: true,
  user: {
    select: {
      name: true,
    },
  },
} as const;

const dailyWorklistWhere = (todayStart: Date, userId?: string) => ({
  ...(userId ? { userId } : {}),
  closing: false,
  canceledAt: null,
  isDone: false,
  OR: [
    {
      tanggalMulai: null,
    },
    {
      tanggalMulai: {
        lte: todayStart,
      },
    },
  ],
});

async function getDailyBriefingAcked(input: {
  userId: string;
  briefingDate: Date;
  briefingType: string;
}) {
  const ack = await prisma.plannerDailyBriefingAck.findUnique({
    where: {
      userId_briefingDate_briefingType: {
        userId: input.userId,
        briefingDate: input.briefingDate,
        briefingType: input.briefingType,
      },
    },
    select: {
      id: true,
    },
  });

  return Boolean(ack);
}

const monthlyKpiRowSelect = {
  id: true,
  userId: true,
  month: true,
  year: true,
  scoreKinerja: true,
  scoreDisiplin: true,
  totalScore: true,
  user: {
    select: {
      name: true,
    },
  },
} as const;

const yearlyKpiRowSelect = {
  id: true,
  userId: true,
  year: true,
  avgScore: true,
  user: {
    select: {
      name: true,
    },
  },
} as const;

const stopCardRowSelect = {
  id: true,
  title: true,
  content: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

function mapAttendanceRows(
  rows: Array<{
    id: string;
    userId: string;
    date: Date;
    status: AttendanceStatus;
    checkIn: Date | null;
    checkOut: Date | null;
    administrativeCheckOutAt: Date | null;
    arrivalStatus: AttendanceItem["arrivalStatus"];
    departureStatus: AttendanceItem["departureStatus"];
    overtimeRuleVersion: AttendanceItem["overtimeRuleVersion"];
    overtimeMorningCalculatedMinutes: number | null;
    overtimeEveningCalculatedMinutes: number | null;
    overtimeCalculatedMinutes: number | null;
    overtimeApprovedMinutes: number | null;
    overtimeStatus: AttendanceItem["overtimeStatus"];
    systemClosedAt: Date | null;
    overtimeReviewedAt: Date | null;
    overtimeReviewerNote: string | null;
    attendancePayValue: number | null;
    attendancePayValueUpdatedAt: Date | null;
    payScheme?: PayScheme | null;
    overtimeReviewedBy: {
      name: string;
    } | null;
    user: {
      name: string;
      email: string;
    };
  }>,
  overrideMap: Map<string, WorkdayOverrideRow> = new Map(),
): AttendanceItem[] {
  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    name: row.user.name,
    email: row.user.email,
    date: row.date,
    status:
      row.status === AttendanceStatus.OFF
        ? AttendanceStatus.OFF
        : resolveAttendanceStatus(
            row.date,
            row.checkIn,
            resolveWorkdaySchedule(row.date, overrideMap.get(buildWorkdayDateKey(row.date))),
          ),
    checkIn: row.checkIn,
    checkOut: row.checkOut,
    administrativeCheckOutAt: row.administrativeCheckOutAt,
    arrivalStatus: row.arrivalStatus,
    departureStatus: row.departureStatus,
    overtimeRuleVersion: row.overtimeRuleVersion,
    overtimeMorningCalculatedMinutes: row.overtimeMorningCalculatedMinutes,
    overtimeEveningCalculatedMinutes: row.overtimeEveningCalculatedMinutes,
    overtimeCalculatedMinutes: row.overtimeCalculatedMinutes,
    overtimeApprovedMinutes: row.overtimeApprovedMinutes,
    overtimeStatus: row.overtimeStatus,
    systemClosedAt: row.systemClosedAt,
    overtimeReviewedAt: row.overtimeReviewedAt,
    overtimeReviewerName: row.overtimeReviewedBy?.name ?? null,
    overtimeReviewerNote: row.overtimeReviewerNote,
    attendancePayValue: row.attendancePayValue,
    attendancePayValueUpdatedAt: row.attendancePayValueUpdatedAt,
    hasAttendanceRecord: true,
    payScheme: row.payScheme ?? null,
    canRequestCorrection:
      row.checkIn !== null &&
      row.checkOut === null &&
      row.systemClosedAt !== null &&
      canRequestMissingCheckoutCorrection(row.date),
    correctionDeadlineAt: row.checkIn ? getCorrectionDeadlineForAttendance(row.date) : null,
  }));
}

function mapOwnerAttendanceOverviewRows(
  employees: Array<{
    id: string;
    name: string;
    email: string;
    compensationRecords: Array<{
      payScheme: PayScheme;
    }>;
  }>,
  attendanceRows: Array<{
    id: string;
    userId: string;
    date: Date;
    status: AttendanceStatus;
    checkIn: Date | null;
    checkOut: Date | null;
    administrativeCheckOutAt: Date | null;
    arrivalStatus: AttendanceItem["arrivalStatus"];
    departureStatus: AttendanceItem["departureStatus"];
    overtimeRuleVersion: AttendanceItem["overtimeRuleVersion"];
    overtimeMorningCalculatedMinutes: number | null;
    overtimeEveningCalculatedMinutes: number | null;
    overtimeCalculatedMinutes: number | null;
    overtimeApprovedMinutes: number | null;
    overtimeStatus: AttendanceItem["overtimeStatus"];
    systemClosedAt: Date | null;
    overtimeReviewedAt: Date | null;
    overtimeReviewerNote: string | null;
    attendancePayValue: number | null;
    attendancePayValueUpdatedAt: Date | null;
    overtimeReviewedBy: {
      name: string;
    } | null;
    user: {
      name: string;
      email: string;
    };
  }>,
  date: Date,
  overrideMap: Map<string, WorkdayOverrideRow> = new Map(),
): AttendanceItem[] {
  const attendanceByUserId = new Map(attendanceRows.map((row) => [row.userId, row]));

  return employees.map((employee) => {
    const payScheme = employee.compensationRecords[0]?.payScheme ?? null;
    const attendance = attendanceByUserId.get(employee.id);

    if (attendance) {
      return mapAttendanceRows(
        [
          {
            ...attendance,
            payScheme,
          },
        ],
        overrideMap,
      )[0];
    }

    return {
      id: `missing-${employee.id}-${date.toISOString().slice(0, 10)}`,
      userId: employee.id,
      name: employee.name,
      email: employee.email,
      date,
      status: null,
      checkIn: null,
      checkOut: null,
      administrativeCheckOutAt: null,
      arrivalStatus: null,
      departureStatus: null,
      overtimeRuleVersion: null,
      overtimeMorningCalculatedMinutes: null,
      overtimeEveningCalculatedMinutes: null,
      overtimeCalculatedMinutes: null,
      overtimeApprovedMinutes: null,
      overtimeStatus: null,
      systemClosedAt: null,
      overtimeReviewedAt: null,
      overtimeReviewerName: null,
      overtimeReviewerNote: null,
      attendancePayValue: null,
      attendancePayValueUpdatedAt: null,
      hasAttendanceRecord: false,
      payScheme,
      canRequestCorrection: false,
      correctionDeadlineAt: null,
    };
  });
}

function mapAttendanceCorrectionRequests(
  rows: Awaited<ReturnType<typeof getEmployeeAttendanceCorrectionRequests>>,
): AttendanceCorrectionRequestItem[] {
  return rows.map((row) => ({
    id: row.id,
    attendanceId: row.attendanceId,
    attendanceDate: row.attendance.date,
    checkIn: row.attendance.checkIn,
    checkOut: row.attendance.checkOut,
    requestedCheckoutAt: row.requestedCheckoutAt,
    approvedCheckoutAt: row.approvedCheckoutAt,
    requestedMinutes: row.requestedMinutes,
    approvedMinutes: row.approvedMinutes,
    calculatedMinutes: row.calculatedMinutes,
    reason: row.reason,
    workDescription: row.workDescription,
    additionalNote: row.additionalNote,
    status: row.status,
    reviewerNote: row.reviewerNote,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
  }));
}

function mapAttendanceVerificationRows(
  rows: Awaited<ReturnType<typeof getAttendanceVerificationRows>>,
): AttendanceVerificationItem[] {
  return rows.map((row) => ({
    attendanceId: row.attendanceId,
    userId: row.userId,
    name: row.name,
    email: row.email,
    date: row.date,
    checkIn: row.checkIn,
    checkOut: row.checkOut,
    administrativeCheckOutAt: row.administrativeCheckOutAt,
    arrivalStatus: row.arrivalStatus as AttendanceVerificationItem["arrivalStatus"],
    departureStatus: row.departureStatus as AttendanceVerificationItem["departureStatus"],
    overtimeStatus: row.overtimeStatus,
    overtimeMorningCalculatedMinutes: row.overtimeMorningCalculatedMinutes,
    overtimeEveningCalculatedMinutes: row.overtimeEveningCalculatedMinutes,
    overtimeCalculatedMinutes: row.overtimeCalculatedMinutes,
    overtimeApprovedMinutes: row.overtimeApprovedMinutes,
    overtimeWorkBrand: row.overtimeWorkBrand,
    overtimeWorkDescription: row.overtimeWorkDescription,
    overtimeCanceledAt: row.overtimeCanceledAt,
    overtimeCancellationReason: row.overtimeCancellationReason,
    overtimeCancellationNote: row.overtimeCancellationNote,
    latestRequest: row.latestRequest
      ? {
          id: row.latestRequest.id,
          attendanceId: row.attendanceId,
          attendanceDate: row.date,
          checkIn: row.checkIn,
          checkOut: row.checkOut,
          requestedCheckoutAt: row.latestRequest.requestedCheckoutAt,
          approvedCheckoutAt: row.latestRequest.approvedCheckoutAt,
          requestedMinutes: row.latestRequest.requestedMinutes,
          approvedMinutes: row.latestRequest.approvedMinutes,
          calculatedMinutes: row.latestRequest.calculatedMinutes,
          reason: row.latestRequest.reason,
          workDescription: row.latestRequest.workDescription,
          additionalNote: row.latestRequest.additionalNote,
          status: row.latestRequest.status,
          reviewerNote: row.latestRequest.reviewerNote,
          reviewedAt: row.latestRequest.reviewedAt,
          createdAt: row.latestRequest.reviewedAt ?? row.latestRequest.requestedCheckoutAt,
        }
      : null,
  }));
}

function mapProgressRows(
  rows: Array<{
    id: string;
    pekerjaan: string;
    detail: string | null;
    userId: string;
    targetSelesai: Date | null;
    tanggalMulai: Date | null;
    tanggalSelesai: Date | null;
    tanggalRevisi: Date | null;
    revisiDone: Date | null;
    closing: boolean;
    isDone: boolean;
    canceledAt: Date | null;
    createdAt: Date;
    user: {
      name: string;
    };
  }>,
): ProgressItem[] {
  return rows.map((row) => ({
    id: row.id,
    pekerjaan: row.pekerjaan,
    detail: row.detail,
    userId: row.userId,
    name: row.user.name,
    targetSelesai: row.targetSelesai,
    tanggalMulai: row.tanggalMulai,
    tanggalSelesai: row.tanggalSelesai,
    tanggalRevisi: row.tanggalRevisi,
    revisiDone: row.revisiDone,
    closing: row.closing,
    isDone: row.isDone,
    canceledAt: row.canceledAt,
    createdAt: row.createdAt,
  }));
}

function mapMonthlyKpis(
  rows: Array<{
    id: string;
    userId: string;
    month: number;
    year: number;
    scoreKinerja: number;
    scoreDisiplin: number;
    totalScore: number;
    user: {
      name: string;
    };
  }>,
): MonthlyKpiItem[] {
  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    name: row.user.name,
    month: row.month,
    year: row.year,
    scoreKinerja: row.scoreKinerja,
    scoreDisiplin: row.scoreDisiplin,
    totalScore: row.totalScore,
  }));
}

function mapYearlyKpis(
  rows: Array<{
    id: string;
    userId: string;
    year: number;
    avgScore: number;
    user: {
      name: string;
    };
  }>,
): YearlyKpiItem[] {
  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    name: row.user.name,
    year: row.year,
    avgScore: row.avgScore,
  }));
}

function mapLockedKpiMonths(
  rows: Array<{
    year: number;
    month: number;
    lockedAt: Date;
    lockedBy: {
      name: string;
    };
  }>,
): LockedKpiMonthItem[] {
  return rows.map((row) => ({
    key: `${row.year}-${row.month}`,
    label: formatMonthYear(row.month, row.year),
    lockedAt: row.lockedAt,
    lockedByName: row.lockedBy.name,
  }));
}

function mapOwnerStopCards(
  rows: Array<{
    id: string;
    title: string;
    content: string;
    status: OwnerStopCardItem["status"];
    createdAt: Date;
    updatedAt: Date;
  }>,
): OwnerStopCardItem[] {
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    content: row.content,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

function mapEmployeeStopCards(
  rows: Array<{
    id: string;
    title: string;
    content: string;
    status: EmployeeStopCardItem["status"];
    createdAt: Date;
    updatedAt: Date;
  }>,
): EmployeeStopCardItem[] {
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    content: row.content,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

function sortMonthlyKpisAlphabetically(rows: MonthlyKpiItem[]) {
  return [...rows].sort((left, right) => left.name.localeCompare(right.name, "id"));
}

function buildMonthKey(year: number, month: number) {
  return `${year}-${month}`;
}

function compareYearMonth(
  left: {
    year: number;
    month: number;
  },
  right: {
    year: number;
    month: number;
  },
) {
  if (left.year !== right.year) {
    return left.year - right.year;
  }

  return left.month - right.month;
}

function buildMonthOptions(rows: Array<{ year: number; month: number }>): DashboardMonthOption[] {
  const uniqueRows = new Map<string, DashboardMonthOption>();

  rows.forEach((row) => {
    const key = buildMonthKey(row.year, row.month);

    if (!uniqueRows.has(key)) {
      uniqueRows.set(key, {
        key,
        label: formatMonthYear(row.month, row.year),
        year: row.year,
        month: row.month,
      });
    }
  });

  return Array.from(uniqueRows.values()).sort((left, right) => compareYearMonth(right, left));
}

function findMonthOption(options: DashboardMonthOption[], monthKey?: string | null) {
  if (!monthKey) {
    return null;
  }

  return options.find((option) => option.key === monthKey) ?? null;
}

function getInclusiveMonthRange(start: DashboardMonthOption, end: DashboardMonthOption) {
  const months: DashboardMonthOption[] = [];
  let year = start.year;
  let month = start.month;

  while (year < end.year || (year === end.year && month <= end.month)) {
    months.push({
      key: buildMonthKey(year, month),
      label: formatMonthYear(month, year),
      year,
      month,
    });

    month += 1;

    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  return months;
}

function formatSimulationPeriodLabel(start: DashboardMonthOption, end: DashboardMonthOption) {
  if (start.key === end.key) {
    return start.label;
  }

  return `${start.label} - ${end.label}`;
}

function summarizeAttendance(attendanceRows: AttendanceItem[]) {
  return attendanceRows.reduce(
    (summary, row) => {
      if (row.status === AttendanceStatus.ONTIME) {
        summary.onTime += 1;
      } else if (row.status === AttendanceStatus.LATE) {
        summary.late += 1;
      } else if (row.status === AttendanceStatus.OFF) {
        summary.off += 1;
      }

      return summary;
    },
    {
      onTime: 0,
      late: 0,
      off: 0,
    },
  );
}

async function getAssignableUsers() {
  const activeKaryawanWhere = await buildActiveKaryawanWhere();
  return prisma.user.findMany({
    where: activeKaryawanWhere,
    orderBy: {
      name: "asc",
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      employmentStartDate: true,
    },
  });
}

function createEmptyOwnerDashboardData(
  now: Date,
  activeTab: OwnerDashboardTab,
): OwnerDashboardData {
  const { month: currentMonth, year: currentYear } = getAppDateParts(now);
  const slipMonthOptions = buildRecentMonthOptions(12, now);
  const defaultSlipMonth = slipMonthOptions[0] ?? null;

  return {
    activeTab,
    teamSize: 0,
    teamUsers: [],
    plannerCalendarItems: [],
    todayWorklist: [],
    dailyBriefingAcked: true,
    attendanceRuleV2Enabled: getAttendanceRuleConfig().ruleV2Enabled,
    attendanceRuleV2PayrollEnabled: getAttendanceRuleConfig().payrollV2Enabled,
    attendanceRuleEffectiveDate: getAttendanceRuleConfig().effectiveDate
      ? formatAttendanceRuleDate(getAttendanceRuleConfig().effectiveDate!)
      : null,
    attendanceCorrectionDeadlineLabel: getAttendanceRuleConfig().correctionDeadlineLabel,
    kpiMonthOptions: [],
    kpiTrendMonths: [],
    kpiTrendSeries: [],
    selectedKpiMonth: null,
    monthlyKpiPeriodLabel: formatMonthYear(currentMonth, currentYear),
    monthlyKpiIsFinal: false,
    selectedKpiMonthLock: null,
    lockedKpiMonthOptions: [],
    selectedLockedKpiMonth: null,
    selectedLockedMonthlyKpis: [],
    attendanceToday: [],
    attendanceSummary: {
      onTime: 0,
      late: 0,
      off: 0,
    },
    recentProgress: [],
    completedProgressRows: [],
    completedProgressCount: 0,
    openProgressCount: 0,
    monthlyKpis: [],
    yearlyKpis: [],
    lockedKpiMonths: [],
    stopCards: [],
    bonusPreview: [],
    simulationMonthOptions: [],
    simulationStartMonthKey: "",
    simulationEndMonthKey: "",
    simulationAmount: 0,
    simulationIsFullyLocked: false,
    simulationPeriodLabel: "Belum ada periode KPI",
    simulationRows: [],
    activeFinanceYear: currentYear,
    monitoringPeriodPreset: "this-week",
    selectedMonitoringStartDate: "",
    selectedMonitoringEndDate: "",
    selectedMonitoringPeriodLabel: "",
    selectedMonitoringPeriodIsValid: true,
    selectedMonitoringPeriodError: null,
    selectedMonitoringTotalLabel: "Total periode",
    selectedMonitoringUserId: "",
    selectedMonitoringUserName: null,
    overtimeRows: [],
    overtimeMonthlyTotalHours: 0,
    periodPaymentSummary: {
      employeeName: null,
      periodLabel: "",
      reimbursementUnpaidTotal: 0,
      reimbursementItemCount: 0,
      addonUnpaidTotal: 0,
      addonItemCount: 0,
      approvedOvertimeMinutes: 0,
      overtimeItemCount: 0,
      overtimeAmount: 0,
      transferTotal: 0,
      statusLabel: "Belum bisa diproses",
      canCreateReceipt: false,
      disabledReason: "Pilih satu karyawan dan periode yang valid.",
    },
    attendanceReviewSummary: {
      missingCheckoutCount: 0,
      correctionRequestCount: 0,
      pendingReviewCount: 0,
      approvedCount: 0,
      rejectedCount: 0,
      approvedMinutesTotal: 0,
    },
    attendanceVerificationRows: [],
    overtimeShadowRows: [],
    addonRows: [],
    addonMonthlyTotalQuantity: 0,
    slipGaji: {
      monthOptions: slipMonthOptions,
      selectedMonthKey: defaultSlipMonth?.key ?? "",
      selectedMonthLabel: defaultSlipMonth?.label ?? "Belum ada periode",
      selectedUserId: "",
      selectedUserName: null,
      attendanceRecap: {
        onTime: 0,
        late: 0,
        checkoutAfterFive: 0,
      },
      overtimeTotalHours: 0,
      monthlyKpi: null,
      averageKpi: null,
      bonusKpi: 0,
      bonusKpiAvailable: false,
      bonusKpiMessage: null,
      financeBonusPool: 0,
      earningSummary: null,
    },
    finance: null,
    salesMarketing: {
      canAccess: true,
      driveFolderUrl: "https://drive.google.com/",
      managerKpi: {
        activationDate: "2026-09-01",
        assignments: [],
        canManage: false,
        isOperationalManager: false,
        isOwner: true,
        reports: [],
        salesDeals: [],
        selectedMonth: 1,
        selectedYear: 2026,
        ownerRows: [],
        summary: {
          averageMarketingKpi: 0,
          completeTargetManagers: 0,
          totalApproaching: 0,
          totalFollowUp: 0,
          dealCount: 0,
          totalContractValue: 0,
          totalAmountReceived: 0,
          totalReceivable: 0,
          conversionRate: 0,
        },
      },
      periodStart: "",
      periodEnd: "",
      activities: [],
      prospects: [],
      transactions: [],
      permissions: [],
      employees: [],
      followUps: [],
      selectedUserId: null,
      selectedMonth: 1,
      selectedYear: 2026,
      monthLabel: "",
      availableYears: [],
      charts: {
        marketing: [],
        sales: [],
        teamContribution: [],
      },
      summary: {
        activeTeam: 0,
        marketingActivities: 0,
        prospects: 0,
        followUps: 0,
        transactions: 0,
        submittedReports: 0,
        revenue: 0,
        conversionRate: 0,
        pipeline: 0,
        receivedRevenue: 0,
      },
    },
  };
}

async function buildOwnerDashboardData(input?: {
  currentUserId?: string;
  kpiMonthKey?: string;
  slipMonthKey?: string;
  slipUserId?: string;
  tab?: OwnerDashboardTab;
  lockedMonthKey?: string;
  monitoringMonthKey?: string;
  monitoringPeriodPreset?: string;
  monitoringStartDate?: string;
  monitoringEndDate?: string;
  monitoringUserId?: string;
  simulationAmount?: string;
  simulationEndMonthKey?: string;
  simulationStartMonthKey?: string;
  salesMarketingUserId?: string;
  salesMarketingMonth?: string;
  salesMarketingYear?: string;
}): Promise<OwnerDashboardData> {
  const now = new Date();
  const todayStart = startOfDay(now);
  const tomorrowStart = addDays(todayStart, 1);
  const { month: currentMonth, year: currentYear } = getAppDateParts(now);
  const activeTab = input?.tab ?? "daily";
  const baseData = createEmptyOwnerDashboardData(now, activeTab);

  if (activeTab === "daily") {
    const [
      activeEmployees,
      teamUsers,
      attendanceRows,
      progressRows,
      todayWorklistRows,
      dailyBriefingAcked,
      completedProgressRows,
      completedProgressCount,
      openProgressCount,
      stopCardRows,
      finance,
      plannerCalendarItems,
    ] = await Promise.all([
      prisma.user.findMany({
        where: await buildActiveKaryawanWhere(),
        orderBy: {
          name: "asc",
        },
        select: {
          id: true,
          name: true,
          email: true,
          compensationRecords: {
            where: {
              effectiveFrom: {
                lte: todayStart,
              },
              OR: [
                {
                  effectiveUntil: null,
                },
                {
                  effectiveUntil: {
                    gte: todayStart,
                  },
                },
              ],
            },
            orderBy: {
              effectiveFrom: "desc",
            },
            take: 1,
            select: {
              payScheme: true,
            },
          },
        },
      }),
      getAssignableUsers(),
      prisma.attendance.findMany({
        where: {
          date: {
            gte: todayStart,
            lt: tomorrowStart,
          },
        },
        select: attendanceRowSelect,
        orderBy: {
          createdAt: "desc",
        },
      }),
      prisma.dailyProgress.findMany({
        where: {
          closing: false,
          canceledAt: null,
        },
        select: progressRowSelect,
        orderBy: {
          createdAt: "desc",
        },
      }),
      prisma.dailyProgress.findMany({
        where: dailyWorklistWhere(todayStart),
        select: progressRowSelect,
        orderBy: [{ targetSelesai: "asc" }, { createdAt: "desc" }],
      }),
      input?.currentUserId
        ? getDailyBriefingAcked({
            userId: input.currentUserId,
            briefingDate: todayStart,
            briefingType: "team-worklist",
          })
        : Promise.resolve(true),
      prisma.dailyProgress.findMany({
        where: {
          closing: true,
          hiddenFromDashboard: false,
          canceledAt: null,
        },
        select: progressRowSelect,
        orderBy: {
          updatedAt: "desc",
        },
        take: 6,
      }),
      prisma.dailyProgress.count({
        where: {
          closing: true,
          hiddenFromDashboard: false,
          canceledAt: null,
        },
      }),
      prisma.dailyProgress.count({
        where: {
          closing: false,
          canceledAt: null,
        },
      }),
      prisma.stopCard.findMany({
        where: {
          hiddenFromOwnerDashboard: false,
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 8,
        select: stopCardRowSelect,
      }),
      prisma.companyFinance.findFirst({
        orderBy: {
          year: "desc",
        },
        select: {
          year: true,
          netProfit: true,
          bonusPool: true,
        },
      }),
      getPlannerCalendarItems(),
    ]);

    const attendanceOverrideMap = await getWorkdayOverrideMapForDates(
      [todayStart, ...attendanceRows.map((row) => row.date)],
    );
    const attendanceToday = mapOwnerAttendanceOverviewRows(
      activeEmployees,
      attendanceRows,
      todayStart,
      attendanceOverrideMap,
    );

    return {
      ...baseData,
      teamSize: activeEmployees.length,
      teamUsers,
      plannerCalendarItems,
      todayWorklist: mapProgressRows(todayWorklistRows),
      dailyBriefingAcked,
      attendanceToday,
      attendanceSummary: summarizeAttendance(attendanceToday),
      recentProgress: mapProgressRows(progressRows),
      completedProgressRows: mapProgressRows(completedProgressRows),
      completedProgressCount,
      openProgressCount,
      stopCards: mapOwnerStopCards(stopCardRows),
      activeFinanceYear: finance?.year ?? currentYear,
      finance: finance
        ? {
            year: finance.year,
            netProfit: finance.netProfit,
            bonusPool: finance.bonusPool,
          }
        : null,
    };
  }

  if (activeTab === "addon") {
    const allTeamUsers = await getAssignableUsers();
    const fallbackMonitoringDate = formatDateInput(now);
    const hasMonitoringInput = Boolean(
      input?.monitoringPeriodPreset ||
      input?.monitoringStartDate ||
      input?.monitoringEndDate,
    );
    const selectedMonitoringPeriod = resolveMonitoringPeriod({
      preset: hasMonitoringInput ? input?.monitoringPeriodPreset : "custom",
      startDate: input?.monitoringStartDate ?? (hasMonitoringInput ? undefined : fallbackMonitoringDate),
      endDate: input?.monitoringEndDate ?? (hasMonitoringInput ? undefined : fallbackMonitoringDate),
      anchor: now,
    });
    const teamUsers = allTeamUsers.filter(
      (teamUser) =>
        !teamUser.employmentStartDate ||
        teamUser.employmentStartDate.getTime() < selectedMonitoringPeriod.endDate.getTime(),
    );
    const { month: periodMonth, year: periodYear } = getAppDateParts(selectedMonitoringPeriod.startDate);
    const selectedMonitoringUser =
      input?.monitoringUserId && teamUsers.some((teamUser) => teamUser.id === input.monitoringUserId)
        ? teamUsers.find((teamUser) => teamUser.id === input.monitoringUserId) ?? null
        : null;
    const [overtimeSummary, addonSummary, attendanceReviewSummary, attendanceVerificationRows] = await Promise.all([
      getPeriodOvertimeSummary({
        startDate: selectedMonitoringPeriod.startDate,
        endDate: selectedMonitoringPeriod.endDate,
        userId: selectedMonitoringUser?.id,
      }),
      getMonthlyAddonSummary({
        year: periodYear,
        month: periodMonth,
        userId: selectedMonitoringUser?.id,
      }),
      getAttendanceReviewSummary({
        year: periodYear,
        month: periodMonth,
        startDate: selectedMonitoringPeriod.startDate,
        endDate: selectedMonitoringPeriod.endDate,
        userId: selectedMonitoringUser?.id,
      }),
      getAttendanceVerificationRows({
        year: periodYear,
        month: periodMonth,
        startDate: selectedMonitoringPeriod.startDate,
        endDate: selectedMonitoringPeriod.endDate,
        userId: selectedMonitoringUser?.id,
        limit: 24,
      }),
    ]);

    return {
      ...baseData,
      teamUsers,
      monitoringPeriodPreset: selectedMonitoringPeriod.preset,
      selectedMonitoringStartDate: selectedMonitoringPeriod.startDateInput,
      selectedMonitoringEndDate: selectedMonitoringPeriod.endDateInput,
      selectedMonitoringPeriodLabel: selectedMonitoringPeriod.label,
      selectedMonitoringPeriodIsValid: selectedMonitoringPeriod.isValid,
      selectedMonitoringPeriodError: selectedMonitoringPeriod.errorMessage,
      selectedMonitoringTotalLabel: "Total tanggal",
      selectedMonitoringUserId: selectedMonitoringUser?.id ?? "",
      selectedMonitoringUserName: selectedMonitoringUser?.name ?? null,
      overtimeRows: overtimeSummary.rows,
      overtimeMonthlyTotalHours: overtimeSummary.totalHours,
      attendanceReviewSummary,
      attendanceVerificationRows: mapAttendanceVerificationRows(attendanceVerificationRows),
      addonRows: addonSummary.rows,
      addonMonthlyTotalQuantity: addonSummary.totalQuantity,
    };
  }

  if (activeTab === "slip") {
    const [teamUsers, slipGaji] = await Promise.all([
      getAssignableUsers(),
      getOwnerSlipGajiData({
        userId: input?.slipUserId,
        monthKey: input?.slipMonthKey,
        anchor: now,
      }),
    ]);

    return {
      ...baseData,
      teamUsers,
      teamSize: teamUsers.length,
      slipGaji,
    };
  }

  const [teamUsers, yearlyRows, allMonthlyPeriodRows, lockedKpiRows, finance] =
    await Promise.all([
      getAssignableUsers(),
      (async () => {
        const activeKaryawanWhere = await buildActiveKaryawanWhere();
        return prisma.kpiYearly.findMany({
          where: {
            year: currentYear,
            user: activeKaryawanWhere,
          },
          select: yearlyKpiRowSelect,
          orderBy: {
            avgScore: "desc",
          },
          take: 12,
        });
      })(),
      prisma.kpiMonthly.findMany({
        where: {
          user: {
            role: UserRole.KARYAWAN,
            email: {
              notIn: [...EXCLUDED_OPERATIONAL_EMAILS],
            },
          },
        },
        distinct: ["year", "month"],
        select: {
          year: true,
          month: true,
        },
        orderBy: [
          {
            year: "desc",
          },
          {
            month: "desc",
          },
        ],
      }),
      prisma.kpiMonthLock.findMany({
        include: {
          lockedBy: {
            select: {
              name: true,
            },
          },
        },
        orderBy: [
          {
            year: "desc",
          },
          {
            month: "desc",
          },
        ],
        take: 6,
      }),
      prisma.companyFinance.findFirst({
        orderBy: {
          year: "desc",
        },
        select: {
          year: true,
          netProfit: true,
          bonusPool: true,
        },
      }),
    ]);

  const kpiMonthOptions = buildMonthOptions([
    ...allMonthlyPeriodRows,
    {
      year: currentYear,
      month: currentMonth,
    },
  ]);
  const defaultKpiMonth =
    findMonthOption(kpiMonthOptions, buildMonthKey(currentYear, currentMonth)) ??
    kpiMonthOptions[0] ??
    null;
  const kpiTrendMonths = [...kpiMonthOptions].slice(0, 12).reverse();
  const selectedKpiMonth = findMonthOption(kpiMonthOptions, input?.kpiMonthKey) ?? defaultKpiMonth;
  const monthlyRows = selectedKpiMonth
      ? await prisma.kpiMonthly.findMany({
          where: {
            year: selectedKpiMonth.year,
            month: selectedKpiMonth.month,
            user: await buildActiveKaryawanWhere(),
          },
          select: monthlyKpiRowSelect,
          orderBy: {
            totalScore: "desc",
          },
          take: 12,
        })
    : [];
  const trendRows = kpiTrendMonths.length
    ? await prisma.kpiMonthly.findMany({
        where: {
          OR: kpiTrendMonths.map((monthOption) => ({
            year: monthOption.year,
            month: monthOption.month,
          })),
          user: await buildActiveKaryawanWhere(),
        },
        select: monthlyKpiRowSelect,
      })
    : [];

  const monthlyKpis = sortMonthlyKpisAlphabetically(mapMonthlyKpis(monthlyRows));
  const mappedTrendRows = mapMonthlyKpis(trendRows);
  const kpiTrendSeries = teamUsers
    .map<KpiTrendSeriesItem>((user) => {
      const userRows = mappedTrendRows.filter((row) => row.userId === user.id);
      const points = kpiTrendMonths.map((monthOption) => {
        const existing = userRows.find(
          (row) => row.year === monthOption.year && row.month === monthOption.month,
        );

        return {
          monthKey: monthOption.key,
          label: monthOption.label,
          scoreKinerja: existing?.scoreKinerja ?? null,
          scoreDisiplin: existing?.scoreDisiplin ?? null,
          totalScore: existing?.totalScore ?? null,
        };
      });
      const latestScore =
        [...points]
          .reverse()
          .find((point) => point.totalScore !== null)?.totalScore ?? null;

      return {
        userId: user.id,
        name: user.name,
        latestScore,
        points,
      };
    })
    .filter((row) => row.points.some((point) => point.totalScore !== null))
    .sort((left, right) => {
      const leftScore = left.latestScore ?? -1;
      const rightScore = right.latestScore ?? -1;

      if (rightScore !== leftScore) {
        return rightScore - leftScore;
      }

      return left.name.localeCompare(right.name, "id");
    });
  const yearlyKpis = mapYearlyKpis(yearlyRows);
  const bonusPool = finance?.bonusPool ?? 0;
  const eligibleKpis = yearlyKpis.filter((row) => row.avgScore >= 70);
  const totalEligibleKpi = eligibleKpis.reduce((sum, row) => sum + row.avgScore, 0);
  const lockedKpiMonthOptions = buildMonthOptions(
    lockedKpiRows.map((row) => ({
      year: row.year,
      month: row.month,
    })),
  );
  const selectedLockedMonth =
    findMonthOption(lockedKpiMonthOptions, input?.lockedMonthKey) ?? lockedKpiMonthOptions[0] ?? null;
  const selectedLockedMonthMeta = selectedLockedMonth
    ? lockedKpiRows.find(
        (row) => row.year === selectedLockedMonth.year && row.month === selectedLockedMonth.month,
      ) ?? null
    : null;
  const selectedKpiMonthMeta = selectedKpiMonth
    ? lockedKpiRows.find(
        (row) => row.year === selectedKpiMonth.year && row.month === selectedKpiMonth.month,
      ) ?? null
    : null;
  const selectedLockedMonthlyRows = selectedLockedMonth
    ? await prisma.kpiMonthly.findMany({
        where: {
          year: selectedLockedMonth.year,
          month: selectedLockedMonth.month,
          user: await buildActiveKaryawanWhere(),
        },
        select: monthlyKpiRowSelect,
        orderBy: {
          user: {
            name: "asc",
          },
        },
      })
    : [];
  const simulationMonthOptions = buildMonthOptions(allMonthlyPeriodRows);
  const defaultSimulationMonth = simulationMonthOptions[0] ?? null;
  const requestedSimulationStart =
    findMonthOption(simulationMonthOptions, input?.simulationStartMonthKey) ?? defaultSimulationMonth;
  const requestedSimulationEnd =
    findMonthOption(simulationMonthOptions, input?.simulationEndMonthKey) ?? defaultSimulationMonth;

  let simulationStartMonth = requestedSimulationStart;
  let simulationEndMonth = requestedSimulationEnd;

  if (
    simulationStartMonth &&
    simulationEndMonth &&
    compareYearMonth(simulationStartMonth, simulationEndMonth) > 0
  ) {
    simulationStartMonth = requestedSimulationEnd;
    simulationEndMonth = requestedSimulationStart;
  }

  const simulationRangeMonths =
    simulationStartMonth && simulationEndMonth
      ? getInclusiveMonthRange(simulationStartMonth, simulationEndMonth)
      : [];
  const normalizedSimulationAmount = input?.simulationAmount?.trim();
  const simulationAmountValue =
    normalizedSimulationAmount && normalizedSimulationAmount.length > 0
      ? Number(normalizedSimulationAmount)
      : Number.NaN;
  const simulationAmount =
    !Number.isNaN(simulationAmountValue) && simulationAmountValue >= 0
      ? simulationAmountValue
      : bonusPool;
  const simulationRowsRaw =
    simulationRangeMonths.length > 0
      ? await prisma.kpiMonthly.findMany({
          where: {
            OR: simulationRangeMonths.map((monthItem) => ({
              year: monthItem.year,
              month: monthItem.month,
            })),
            user: await buildActiveKaryawanWhere(),
          },
          select: {
            totalScore: true,
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        })
      : [];
  const lockedMonthKeySet = new Set(lockedKpiRows.map((row) => buildMonthKey(row.year, row.month)));
  const simulationIsFullyLocked =
    simulationRangeMonths.length > 0 &&
    simulationRangeMonths.every((monthItem) => lockedMonthKeySet.has(monthItem.key));
  const userKpiMap = new Map<string, { name: string; totalScore: number; monthsCount: number }>();

  simulationRowsRaw.forEach((row) => {
    const existing = userKpiMap.get(row.user.id) ?? {
      name: row.user.name,
      totalScore: 0,
      monthsCount: 0,
    };

    existing.totalScore += row.totalScore;
    existing.monthsCount += 1;
    userKpiMap.set(row.user.id, existing);
  });

  const simulationItems = teamUsers.map<BonusSimulationItem>((user) => {
    const summary = userKpiMap.get(user.id);
    const averageScore =
      summary && summary.monthsCount > 0
        ? Number((summary.totalScore / summary.monthsCount).toFixed(2))
        : 0;

    return {
      userId: user.id,
      name: user.name,
      averageScore,
      monthsCount: summary?.monthsCount ?? 0,
      bonus: 0,
    };
  });
  const eligibleSimulationItems = simulationItems.filter((row) => row.averageScore >= 70);
  const simulationEligibleTotal = eligibleSimulationItems.reduce(
    (sum, row) => sum + row.averageScore,
    0,
  );
  const simulationRows = simulationItems
    .map((row) => ({
      ...row,
      bonus: calculateIndividualBonus({
        bonusPool: simulationAmount,
        individualKpi: row.averageScore,
        totalEligibleKpi: simulationEligibleTotal,
      }),
    }))
    .sort((left, right) => {
      if (right.bonus !== left.bonus) {
        return right.bonus - left.bonus;
      }

      return left.name.localeCompare(right.name, "id");
    });

  return {
    ...baseData,
    teamUsers,
    kpiMonthOptions,
    kpiTrendMonths,
    kpiTrendSeries,
    selectedKpiMonth,
    monthlyKpiPeriodLabel: selectedKpiMonth?.label ?? formatMonthYear(currentMonth, currentYear),
    monthlyKpiIsFinal: Boolean(selectedKpiMonthMeta),
    selectedKpiMonthLock:
      selectedKpiMonth && selectedKpiMonthMeta
        ? ({
            key: selectedKpiMonth.key,
            label: selectedKpiMonth.label,
            lockedAt: selectedKpiMonthMeta.lockedAt,
            lockedByName: selectedKpiMonthMeta.lockedBy.name,
          } satisfies LockedKpiSelection)
        : null,
    lockedKpiMonthOptions,
    selectedLockedKpiMonth:
      selectedLockedMonth && selectedLockedMonthMeta
        ? ({
            key: selectedLockedMonth.key,
            label: selectedLockedMonth.label,
            lockedAt: selectedLockedMonthMeta.lockedAt,
            lockedByName: selectedLockedMonthMeta.lockedBy.name,
          } satisfies LockedKpiSelection)
        : null,
    selectedLockedMonthlyKpis: sortMonthlyKpisAlphabetically(
      mapMonthlyKpis(selectedLockedMonthlyRows),
    ),
    monthlyKpis,
    yearlyKpis,
    lockedKpiMonths: mapLockedKpiMonths(lockedKpiRows),
    bonusPreview: eligibleKpis
      .map((row) => ({
        userId: row.userId,
        name: row.name,
        avgScore: row.avgScore,
        bonus: calculateIndividualBonus({
          bonusPool,
          individualKpi: row.avgScore,
          totalEligibleKpi,
        }),
      }))
      .sort((left, right) => right.bonus - left.bonus),
    simulationMonthOptions,
    simulationStartMonthKey: simulationStartMonth?.key ?? "",
    simulationEndMonthKey: simulationEndMonth?.key ?? "",
    simulationAmount,
    simulationIsFullyLocked,
    simulationPeriodLabel:
      simulationStartMonth && simulationEndMonth
        ? formatSimulationPeriodLabel(simulationStartMonth, simulationEndMonth)
        : "Belum ada periode KPI",
    simulationRows,
    activeFinanceYear: finance?.year ?? currentYear,
    finance: finance
      ? {
          year: finance.year,
          netProfit: finance.netProfit,
          bonusPool: finance.bonusPool,
        }
      : null,
    salesMarketing: await getSalesMarketingOwnerData({
      selectedUserId: input?.salesMarketingUserId,
      selectedMonth: input?.salesMarketingMonth,
      selectedYear: input?.salesMarketingYear,
    }),
  };
}

export async function getOwnerDashboardData(input?: {
  currentUserId?: string;
  tab?: OwnerDashboardTab;
  kpiMonthKey?: string;
  slipMonthKey?: string;
  slipUserId?: string;
  lockedMonthKey?: string;
  monitoringMonthKey?: string;
  monitoringPeriodPreset?: string;
  monitoringStartDate?: string;
  monitoringEndDate?: string;
  monitoringUserId?: string;
  simulationAmount?: string;
  simulationEndMonthKey?: string;
  simulationStartMonthKey?: string;
  salesMarketingUserId?: string;
  salesMarketingMonth?: string;
  salesMarketingYear?: string;
}): Promise<OwnerDashboardData> {
  return buildOwnerDashboardData(input);
}

async function buildAdminDashboardData(
  currentUserId: string,
  options: { isWorklistAdmin?: boolean } = {},
): Promise<AdminDashboardData> {
  const now = new Date();
  const todayStart = startOfDay(now);
  const tomorrowStart = addDays(todayStart, 1);
  const { month: currentMonth, year: currentYear } = getAppDateParts(now);

  const [
    teamUsers,
    attendanceRows,
    progressRows,
    todayWorklistRows,
    dailyBriefingAcked,
    completedProgressRows,
    openProgressCount,
    completedProgressCount,
    monthlyRows,
    addonSummary,
    plannerCalendarItems,
  ] =
    await Promise.all([
      getAssignableUsers(),
      prisma.attendance.findMany({
        where: {
          date: {
            gte: todayStart,
            lt: tomorrowStart,
          },
        },
        select: attendanceRowSelect,
      }),
      prisma.dailyProgress.findMany({
        where: {
          closing: false,
          canceledAt: null,
        },
        select: progressRowSelect,
        orderBy: {
          createdAt: "desc",
        },
      }),
      prisma.dailyProgress.findMany({
        where: dailyWorklistWhere(todayStart),
        select: progressRowSelect,
        orderBy: [{ targetSelesai: "asc" }, { createdAt: "desc" }],
      }),
      getDailyBriefingAcked({
        userId: currentUserId,
        briefingDate: todayStart,
        briefingType: "team-worklist",
      }),
      prisma.dailyProgress.findMany({
        where: {
          closing: true,
          hiddenFromDashboard: false,
          canceledAt: null,
        },
        select: progressRowSelect,
        orderBy: {
          updatedAt: "desc",
        },
        take: 6,
      }),
      prisma.dailyProgress.count({
        where: {
          closing: false,
          canceledAt: null,
        },
      }),
      prisma.dailyProgress.count({
        where: {
          closing: true,
          hiddenFromDashboard: false,
          canceledAt: null,
        },
      }),
      prisma.kpiMonthly.findMany({
        where: {
          year: currentYear,
          month: currentMonth,
          user: await buildActiveKaryawanWhere(),
        },
        select: monthlyKpiRowSelect,
      }),
      getMonthlyAddonSummary({
        year: currentYear,
        month: currentMonth,
      }),
      getPlannerCalendarItems(),
    ]);

  const attendanceOverrideMap = await getWorkdayOverrideMapForDates(
    attendanceRows.map((row) => row.date),
  );
  const attendanceToday = mapAttendanceRows(attendanceRows, attendanceOverrideMap);

  return {
    isWorklistAdmin: options.isWorklistAdmin,
    teamUsers,
    plannerCalendarItems,
    todayWorklist: mapProgressRows(todayWorklistRows),
    dailyBriefingAcked,
    attendanceSummary: summarizeAttendance(attendanceToday),
    progressRows: mapProgressRows(progressRows),
    completedProgressRows: mapProgressRows(completedProgressRows),
    openProgressCount,
    completedProgressCount,
    monthlyKpis: sortMonthlyKpisAlphabetically(mapMonthlyKpis(monthlyRows)),
    addonRows: addonSummary.rows,
    addonMonthLabel: formatMonthYear(currentMonth, currentYear),
    addonMonthlyTotalQuantity: addonSummary.totalQuantity,
  };
}

export async function getAdminDashboardData(
  currentUserId: string,
  options: { isWorklistAdmin?: boolean } = {},
): Promise<AdminDashboardData> {
  return buildAdminDashboardData(currentUserId, options);
}

async function buildEmployeeDashboardData(userId: string): Promise<EmployeeDashboardData> {
  const now = new Date();
  const todayStart = startOfDay(now);
  const tomorrowStart = addDays(todayStart, 1);
  const { month: currentMonth, year: currentYear } = getAppDateParts(now);

  const [
    attendanceToday,
    recentAttendance,
    progressRows,
    todayWorklistRows,
    dailyBriefingAcked,
    monthlyKpi,
    yearlyKpi,
    stopCardRows,
    overtimeSummary,
    addonSummary,
    attendanceCorrections,
    plannerCalendarItems,
    salesMarketing,
  ] = await Promise.all([
    prisma.attendance.findFirst({
      where: {
        userId,
        date: {
          gte: todayStart,
          lt: tomorrowStart,
        },
      },
      select: attendanceRowSelect,
    }),
    prisma.attendance.findMany({
      where: {
        userId,
      },
      select: attendanceRowSelect,
      orderBy: {
        date: "desc",
      },
      take: 7,
    }),
    prisma.dailyProgress.findMany({
      where: {
        userId,
        closing: false,
        canceledAt: null,
      },
      select: progressRowSelect,
      orderBy: {
        createdAt: "desc",
      },
    }),
    prisma.dailyProgress.findMany({
      where: dailyWorklistWhere(todayStart, userId),
      select: progressRowSelect,
      orderBy: [{ targetSelesai: "asc" }, { createdAt: "desc" }],
    }),
    getDailyBriefingAcked({
      userId,
      briefingDate: todayStart,
      briefingType: "employee-worklist",
    }),
    prisma.kpiMonthly.findUnique({
      where: {
        userId_year_month: {
          userId,
          year: currentYear,
          month: currentMonth,
        },
      },
      select: monthlyKpiRowSelect,
    }),
    prisma.kpiYearly.findUnique({
      where: {
        userId_year: {
          userId,
          year: currentYear,
        },
      },
      select: yearlyKpiRowSelect,
    }),
    prisma.stopCard.findMany({
      where: {
        userId,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 6,
      select: stopCardRowSelect,
    }),
    getMonthlyOvertimeSummary({
      year: currentYear,
      month: currentMonth,
      userId,
    }),
    getMonthlyAddonSummary({
      year: currentYear,
      month: currentMonth,
      userId,
    }),
    getEmployeeAttendanceCorrectionRequests(userId),
    getPlannerCalendarItems(),
    getSalesMarketingEmployeeData(userId),
  ]);
  const earningSummary = await getMonthlyEarningSummary({
    year: currentYear,
    month: currentMonth,
    userId,
    overtimeAmount: overtimeSummary.totalAmount,
  });

  const attendanceOverrideMap = await getWorkdayOverrideMapForDates([
    attendanceToday?.date,
    ...recentAttendance.map((row) => row.date),
  ]);
  const todayWorkdayOverride = await getWorkdayOverrideForDate(now);
  const mappedMonthly = monthlyKpi ? mapMonthlyKpis([monthlyKpi])[0] : null;
  const mappedYearly = yearlyKpi ? mapYearlyKpis([yearlyKpi])[0] : null;

  return {
    attendanceRuleV2Enabled: getAttendanceRuleConfig().ruleV2Enabled,
    attendanceCorrectionDeadlineLabel: getAttendanceRuleConfig().correctionDeadlineLabel,
    plannerCalendarItems,
    todayWorklist: mapProgressRows(todayWorklistRows),
    dailyBriefingAcked,
    attendanceToday: attendanceToday
      ? mapAttendanceRows([attendanceToday], attendanceOverrideMap)[0]
      : null,
    recentAttendance: mapAttendanceRows(recentAttendance, attendanceOverrideMap),
    attendanceCorrections: mapAttendanceCorrectionRequests(attendanceCorrections),
    progressRows: mapProgressRows(progressRows),
    monthlyKpi: mappedMonthly,
    yearlyKpi: mappedYearly,
    stopCards: mapEmployeeStopCards(stopCardRows),
    narrative: getKpiNarrative(mappedMonthly?.totalScore, mappedYearly?.avgScore),
    scheduleLabel: getWorkdayOverrideLabel(now, todayWorkdayOverride),
    overtimeRows: overtimeSummary.rows,
    overtimeMonthLabel: formatMonthYear(currentMonth, currentYear),
    overtimeMonthlyTotalHours: overtimeSummary.totalHours,
    addonRows: addonSummary.rows,
    addonMonthLabel: formatMonthYear(currentMonth, currentYear),
    addonMonthlyTotalQuantity: addonSummary.totalQuantity,
    earningSummary,
    salesMarketing,
  };
}

export async function getEmployeeDashboardData(userId: string): Promise<EmployeeDashboardData> {
  return buildEmployeeDashboardData(userId);
}

export function getOwnerOverviewLabel(month: number, year: number) {
  return formatMonthYear(month, year);
}
