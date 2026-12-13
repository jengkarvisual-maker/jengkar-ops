import type {
  AddonType,
  AttendanceArrivalStatus,
  AttendanceDepartureStatus,
  AttendanceOvertimeStatus,
  AttendanceRequestStatus,
  AttendanceRuleVersion,
  AttendanceStatus,
  BillingBrand,
  CancellationReason,
  CommunicationChannel,
  EmployeePersonalityType,
  MarketingActivityResult,
  MarketingActivityType,
  PayScheme,
  ProspectCategory,
  ProspectStatus,
  SalesActivityType,
  SalesMarketingPermissionRole,
  SalesMarketingReportStatus,
  SalesTransactionStatus,
  StopCardStatus,
  UserRole,
} from "@prisma/client";
import type { SalesMarketingManagerData } from "@/lib/sales-marketing-kpi";

export type AttendanceItem = {
  id: string;
  userId: string;
  name: string;
  email: string;
  date: Date;
  status: AttendanceStatus | null;
  checkIn: Date | null;
  checkOut: Date | null;
  administrativeCheckOutAt: Date | null;
  arrivalStatus: AttendanceArrivalStatus | null;
  departureStatus: AttendanceDepartureStatus | null;
  overtimeRuleVersion: AttendanceRuleVersion | null;
  overtimeMorningCalculatedMinutes: number | null;
  overtimeEveningCalculatedMinutes: number | null;
  overtimeCalculatedMinutes: number | null;
  overtimeApprovedMinutes: number | null;
  overtimeStatus: AttendanceOvertimeStatus | null;
  systemClosedAt: Date | null;
  overtimeReviewedAt: Date | null;
  overtimeReviewerName: string | null;
  overtimeReviewerNote: string | null;
  attendancePayValue: number | null;
  attendancePayValueUpdatedAt: Date | null;
  hasAttendanceRecord: boolean;
  payScheme: PayScheme | null;
  canRequestCorrection: boolean;
  correctionDeadlineAt: Date | null;
};

export type AttendanceCorrectionRequestItem = {
  id: string;
  attendanceId: string;
  attendanceDate: Date;
  checkIn: Date | null;
  checkOut: Date | null;
  requestedCheckoutAt: Date;
  approvedCheckoutAt: Date | null;
  requestedMinutes: number | null;
  approvedMinutes: number | null;
  calculatedMinutes: number | null;
  reason: string;
  workDescription: string | null;
  additionalNote: string | null;
  status: AttendanceRequestStatus;
  reviewerNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
};

export type AttendanceVerificationItem = {
  attendanceId: string;
  userId: string;
  name: string;
  email: string;
  date: Date;
  checkIn: Date | null;
  checkOut: Date | null;
  administrativeCheckOutAt: Date | null;
  arrivalStatus: AttendanceArrivalStatus | null;
  departureStatus: AttendanceDepartureStatus | null;
  overtimeStatus: AttendanceOvertimeStatus | null;
  overtimeMorningCalculatedMinutes: number | null;
  overtimeEveningCalculatedMinutes: number | null;
  overtimeCalculatedMinutes: number | null;
  overtimeApprovedMinutes: number | null;
  overtimeWorkBrand: BillingBrand | null;
  overtimeWorkDescription: string | null;
  overtimeCanceledAt: Date | null;
  overtimeCancellationReason: CancellationReason | null;
  overtimeCancellationNote: string | null;
  latestRequest: AttendanceCorrectionRequestItem | null;
};

export type ProgressItem = {
  id: string;
  pekerjaan: string;
  detail: string | null;
  userId: string;
  name: string;
  targetSelesai: Date | null;
  tanggalMulai: Date | null;
  tanggalSelesai: Date | null;
  tanggalRevisi: Date | null;
  revisiDone: Date | null;
  closing: boolean;
  isDone: boolean;
  canceledAt: Date | null;
  createdAt: Date;
};

export type MonthlyKpiItem = {
  id: string;
  userId: string;
  name: string;
  month: number;
  year: number;
  scoreKinerja: number;
  scoreDisiplin: number;
  totalScore: number;
};

export type KpiTrendPoint = {
  monthKey: string;
  label: string;
  scoreKinerja: number | null;
  scoreDisiplin: number | null;
  totalScore: number | null;
};

export type KpiTrendSeriesItem = {
  userId: string;
  name: string;
  latestScore: number | null;
  points: KpiTrendPoint[];
};

export type YearlyKpiItem = {
  id: string;
  userId: string;
  name: string;
  year: number;
  avgScore: number;
};

export type BonusPreviewItem = {
  userId: string;
  name: string;
  avgScore: number;
  bonus: number;
};

export type LockedKpiMonthItem = {
  key: string;
  label: string;
  lockedAt: Date;
  lockedByName: string;
};

export type OwnerStopCardItem = {
  id: string;
  title: string;
  content: string;
  status: StopCardStatus;
  createdAt: Date;
  updatedAt: Date;
};

export type EmployeeStopCardItem = {
  id: string;
  title: string;
  content: string;
  status: StopCardStatus;
  createdAt: Date;
  updatedAt: Date;
};

export type DashboardUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  employmentStartDate?: Date | null;
  employeeQuote?: string | null;
  employeePersonalityType?: EmployeePersonalityType | null;
};

export type DashboardMonthOption = {
  key: string;
  label: string;
  year: number;
  month: number;
};

export type PlannerCalendarDashboardItem = {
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

export type OwnerDashboardTab = "daily" | "addon" | "kpi" | "slip" | "sales-marketing";

export type MonitoringPeriodPreset = "this-week" | "last-week" | "this-month" | "custom";

export type LockedKpiSelection = {
  key: string;
  label: string;
  lockedAt: Date;
  lockedByName: string;
};

export type KpiPeriodSelection = {
  key: string;
  label: string;
  year: number;
  month: number;
};

export type BonusSimulationItem = {
  userId: string;
  name: string;
  averageScore: number;
  monthsCount: number;
  bonus: number;
};

export type SlipGajiData = {
  monthOptions: DashboardMonthOption[];
  selectedMonthKey: string;
  selectedMonthLabel: string;
  selectedUserId: string;
  selectedUserName: string | null;
  attendanceRecap: {
    onTime: number;
    late: number;
    checkoutAfterFive: number;
  };
  overtimeTotalHours: number;
  monthlyKpi: MonthlyKpiItem | null;
  averageKpi: number | null;
  bonusKpi: number;
  bonusKpiAvailable: boolean;
  bonusKpiMessage: string | null;
  financeBonusPool: number;
  earningSummary: EarningSummaryItem | null;
};

export type EarningSummaryItem = {
  userId: string;
  userName: string;
  month: number;
  year: number;
  payScheme: PayScheme;
  monthlySalary: number;
  dailyRate: number;
  paidDayUnits: number;
  paidDays: number;
  basePay: number;
  overtimeAmount: number;
  addonAmount: number;
  totalEarning: number;
  reimbursementAmount: number;
  transferEstimate: number;
};

export type OvertimeItem = {
  attendanceId: string;
  userId: string;
  name: string;
  email: string;
  date: Date;
  checkIn: Date | null;
  checkOut: Date | null;
  potentialOvertimeHours: number;
  overtimeHours: number;
  monthTotalHours: number;
  overtimeStatus: AttendanceOvertimeStatus | null;
  overtimeReviewedAt: Date | null;
  overtimeReviewerName: string | null;
  overtimeWorkBrand: BillingBrand | null;
  isPaid: boolean;
};

export type OvertimeShadowItem = {
  attendanceId: string;
  userId: string;
  name: string;
  email: string;
  date: Date;
  legacyMinutes: number;
  calculatedMinutes: number;
  approvedMinutes: number;
  deltaMinutes: number;
  overtimeStatus: AttendanceOvertimeStatus | null;
};

export type EmployeeAddonItem = {
  id: string;
  userId: string;
  name: string;
  email: string;
  addonDate: Date;
  addonType: AddonType;
  addonTypeLabel: string;
  addonQuantity: number;
  note: string | null;
  monthTotalQuantity: number;
  createdAt: Date;
  updatedAt: Date;
};

export type SalesMarketingActivityItem = {
  id: string;
  userId: string;
  activityDate: Date;
  activityTime: string | null;
  brand: BillingBrand;
  activityType: MarketingActivityType;
  activityCount: number;
  responseCount: number;
  prospectCount: number;
  result: MarketingActivityResult;
  description: string;
  evidenceUrl: string | null;
  evidenceDriveFileId: string | null;
  evidenceDriveUrl: string | null;
  evidenceFileName: string | null;
  evidenceMimeType: string | null;
  evidenceFileSize: number | null;
  evidenceUploadedAt: Date | null;
  reportStatus: SalesMarketingReportStatus;
  ownerNote: string | null;
  createdAt: Date;
  user: {
    name: string;
    email: string;
  };
};

export type SalesMarketingProspectItem = {
  id: string;
  ownerUserId: string;
  clientName: string;
  companyName: string | null;
  category: ProspectCategory;
  offeredBrand: BillingBrand | null;
  contactPerson: string | null;
  contactChannel: CommunicationChannel;
  contactValue: string | null;
  firstContactedAt: Date | null;
  nextFollowUpAt: Date | null;
  status: ProspectStatus;
  estimatedProjectValue: number;
  notes: string | null;
  evidenceUrl: string | null;
  evidenceDriveFileId: string | null;
  evidenceDriveUrl: string | null;
  evidenceFileName: string | null;
  evidenceMimeType: string | null;
  evidenceFileSize: number | null;
  evidenceUploadedAt: Date | null;
  createdAt: Date;
  owner: {
    name: string;
    email: string;
  };
};

export type SalesMarketingTransactionItem = {
  id: string;
  userId: string;
  transactionDate: Date;
  clientName: string;
  companyName: string | null;
  projectName: string;
  brand: BillingBrand;
  activityType: SalesActivityType;
  documentNumber: string | null;
  totalProjectValue: number;
  amount: number;
  paymentMethod: string | null;
  status: SalesTransactionStatus;
  note: string | null;
  evidenceUrl: string | null;
  evidenceDriveFileId: string | null;
  evidenceDriveUrl: string | null;
  evidenceFileName: string | null;
  evidenceMimeType: string | null;
  evidenceFileSize: number | null;
  evidenceUploadedAt: Date | null;
  reportStatus: SalesMarketingReportStatus;
  ownerNote: string | null;
  createdAt: Date;
  user: {
    name: string;
    email: string;
  };
};

export type SalesMarketingEmployeeData = {
  canAccess: boolean;
  driveFolderUrl: string;
  managerKpi: SalesMarketingManagerData;
  periodStart: string;
  periodEnd: string;
  activities: SalesMarketingActivityItem[];
  prospects: SalesMarketingProspectItem[];
  transactions: SalesMarketingTransactionItem[];
  summary: {
    marketingActivities: number;
    prospects: number;
    followUps: number;
    transactions: number;
    submittedReports: number;
    revenue: number;
  };
};

export type SalesMarketingChartSegment = {
  key: string;
  label: string;
  value: number;
  color: string;
  tooltip: string;
};

export type SalesMarketingDailyChartRow = {
  dateKey: string;
  label: string;
  total: number;
  segments: SalesMarketingChartSegment[];
};

export type SalesMarketingTeamContributionRow = {
  userId: string;
  name: string;
  marketingActivities: number;
  transactions: number;
  total: number;
  highlighted: boolean;
};

export type SalesMarketingOwnerData = SalesMarketingEmployeeData & {
  permissions: Array<{
    userId: string;
    role: SalesMarketingPermissionRole;
    user: DashboardUser;
  }>;
  employees: Array<DashboardUser & { hasSalesMarketingAccess: boolean }>;
  followUps: SalesMarketingProspectItem[];
  selectedUserId: string | null;
  selectedMonth: number;
  selectedYear: number;
  monthLabel: string;
  availableYears: number[];
  charts: {
    marketing: SalesMarketingDailyChartRow[];
    sales: SalesMarketingDailyChartRow[];
    teamContribution: SalesMarketingTeamContributionRow[];
  };
  summary: SalesMarketingEmployeeData["summary"] & {
    activeTeam: number;
    conversionRate: number;
    pipeline: number;
    receivedRevenue: number;
  };
};

export type OwnerDashboardData = {
  activeTab: OwnerDashboardTab;
  teamSize: number;
  teamUsers: DashboardUser[];
  plannerCalendarItems: PlannerCalendarDashboardItem[];
  todayWorklist: ProgressItem[];
  dailyBriefingAcked: boolean;
  attendanceRuleV2Enabled: boolean;
  attendanceRuleV2PayrollEnabled: boolean;
  attendanceRuleEffectiveDate: string | null;
  attendanceCorrectionDeadlineLabel: string;
  kpiMonthOptions: DashboardMonthOption[];
  kpiTrendMonths: DashboardMonthOption[];
  kpiTrendSeries: KpiTrendSeriesItem[];
  selectedKpiMonth: KpiPeriodSelection | null;
  monthlyKpiPeriodLabel: string;
  monthlyKpiIsFinal: boolean;
  selectedKpiMonthLock: LockedKpiSelection | null;
  lockedKpiMonthOptions: DashboardMonthOption[];
  selectedLockedKpiMonth: LockedKpiSelection | null;
  selectedLockedMonthlyKpis: MonthlyKpiItem[];
  attendanceToday: AttendanceItem[];
  attendanceSummary: {
    onTime: number;
    late: number;
    off: number;
  };
  recentProgress: ProgressItem[];
  completedProgressRows: ProgressItem[];
  completedProgressCount: number;
  openProgressCount: number;
  monthlyKpis: MonthlyKpiItem[];
  yearlyKpis: YearlyKpiItem[];
  lockedKpiMonths: LockedKpiMonthItem[];
  stopCards: OwnerStopCardItem[];
  bonusPreview: BonusPreviewItem[];
  simulationMonthOptions: DashboardMonthOption[];
  simulationStartMonthKey: string;
  simulationEndMonthKey: string;
  simulationAmount: number;
  simulationIsFullyLocked: boolean;
  simulationPeriodLabel: string;
  simulationRows: BonusSimulationItem[];
  activeFinanceYear: number;
  monitoringPeriodPreset: MonitoringPeriodPreset;
  selectedMonitoringStartDate: string;
  selectedMonitoringEndDate: string;
  selectedMonitoringPeriodLabel: string;
  selectedMonitoringPeriodIsValid: boolean;
  selectedMonitoringPeriodError: string | null;
  selectedMonitoringTotalLabel: string;
  selectedMonitoringUserId: string;
  selectedMonitoringUserName: string | null;
  overtimeRows: OvertimeItem[];
  overtimeMonthlyTotalHours: number;
  periodPaymentSummary: {
    employeeName: string | null;
    periodLabel: string;
    reimbursementUnpaidTotal: number;
    reimbursementItemCount: number;
    addonUnpaidTotal: number;
    addonItemCount: number;
    approvedOvertimeMinutes: number;
    overtimeItemCount: number;
    overtimeAmount: number;
    transferTotal: number;
    statusLabel: string;
    canCreateReceipt: boolean;
    disabledReason: string;
  };
  attendanceReviewSummary: {
    missingCheckoutCount: number;
    correctionRequestCount: number;
    pendingReviewCount: number;
    approvedCount: number;
    rejectedCount: number;
    approvedMinutesTotal: number;
  };
  attendanceVerificationRows: AttendanceVerificationItem[];
  overtimeShadowRows: OvertimeShadowItem[];
  addonRows: EmployeeAddonItem[];
  addonMonthlyTotalQuantity: number;
  salesMarketing: SalesMarketingOwnerData;
  slipGaji: SlipGajiData;
  finance:
    | {
        year: number;
        netProfit: number;
        bonusPool: number;
      }
    | null;
};

export type AdminDashboardData = {
  isWorklistAdmin?: boolean;
  teamUsers: DashboardUser[];
  plannerCalendarItems: PlannerCalendarDashboardItem[];
  todayWorklist: ProgressItem[];
  dailyBriefingAcked: boolean;
  attendanceSummary: {
    onTime: number;
    late: number;
    off: number;
  };
  progressRows: ProgressItem[];
  completedProgressRows: ProgressItem[];
  openProgressCount: number;
  completedProgressCount: number;
  monthlyKpis: MonthlyKpiItem[];
  addonRows: EmployeeAddonItem[];
  addonMonthLabel: string;
  addonMonthlyTotalQuantity: number;
};

export type EmployeeDashboardData = {
  attendanceRuleV2Enabled: boolean;
  attendanceCorrectionDeadlineLabel: string;
  plannerCalendarItems: PlannerCalendarDashboardItem[];
  todayWorklist: ProgressItem[];
  dailyBriefingAcked: boolean;
  attendanceToday: AttendanceItem | null;
  recentAttendance: AttendanceItem[];
  attendanceCorrections: AttendanceCorrectionRequestItem[];
  progressRows: ProgressItem[];
  monthlyKpi: MonthlyKpiItem | null;
  yearlyKpi: YearlyKpiItem | null;
  stopCards: EmployeeStopCardItem[];
  narrative: string;
  scheduleLabel: string;
  overtimeRows: OvertimeItem[];
  overtimeMonthLabel: string;
  overtimeMonthlyTotalHours: number;
  addonRows: EmployeeAddonItem[];
  addonMonthLabel: string;
  addonMonthlyTotalQuantity: number;
  earningSummary: EarningSummaryItem | null;
  salesMarketing: SalesMarketingEmployeeData;
};
