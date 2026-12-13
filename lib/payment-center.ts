import {
  AttendanceOvertimeStatus,
  BillingBrand,
  BillingSubmissionStatus,
  BillingSubmissionType,
  PaymentReceiptStatus,
  UserRole,
} from "@prisma/client";

import {
  getAddonWorkTypeLabel,
  getBillingBrandLabel,
  isBillingBrand,
} from "@/lib/billing-submissions";
import {
  calculateOvertimeAmount,
  OVERTIME_HOURLY_RATE,
} from "@/lib/payment-receipts";
import { prisma } from "@/lib/prisma";
import {
  formatMonitoringPeriodLabel,
  getInclusiveDateRange,
  resolveMonitoringPeriod,
  type MonitoringPeriodPreset,
} from "@/lib/monitoring-period";
import { formatDateInput, formatTime } from "@/lib/utils";

export type PaymentCenterStatusFilter =
  | "PROCESS"
  | "READY"
  | "PAID"
  | "ISSUE"
  | "CANCELED";

export type PaymentCenterFilters = {
  preset: MonitoringPeriodPreset;
  startDate: string;
  endDate: string;
  employeeId: string;
  brand: "ALL" | BillingBrand;
  status: PaymentCenterStatusFilter;
  search: string;
};

export type PaymentCenterItemType = "REIMBURSEMENT" | "ADD_ON" | "OVERTIME";

export type PaymentCenterItem = {
  key: string;
  sourceId: string;
  type: PaymentCenterItemType;
  label: string;
  date: string;
  brand: BillingBrand | null;
  brandLabel: string;
  description: string;
  amount: number;
  quantity: number | null;
  unitRate: number | null;
  overtimeMinutes: number | null;
  timeRange: string | null;
  approvalStatus: string;
  paymentStatus: "UNPAID" | "PAID";
  cancellationStatus: "ACTIVE" | "CANCELED";
  telegramStatus: string | null;
  receiptNumber: string | null;
  receiptId: string | null;
  selectable: boolean;
  disabledReason: string;
};

export type PaymentCenterEmployeeGroup = {
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  reimbursement: {
    count: number;
    total: number;
    items: PaymentCenterItem[];
  };
  addon: {
    count: number;
    total: number;
    items: PaymentCenterItem[];
  };
  overtime: {
    count: number;
    total: number;
    minutes: number;
    items: PaymentCenterItem[];
  };
  selectedDefaultItemKeys: string[];
  selectedDefaultTotal: number;
  selectedDefaultBrandTotals: Array<{ brandLabel: string; amount: number }>;
  totalTransfer: number;
  selectableItemCount: number;
  issueCount: number;
  paidItemCount: number;
  canceledItemCount: number;
  statusLabel: string;
  statusTone: "success" | "warning" | "pending" | "default";
};

export type PaymentCenterData = {
  filters: PaymentCenterFilters;
  periodLabel: string;
  employeeOptions: Array<{ id: string; name: string }>;
  brandOptions: Array<{ value: BillingBrand; label: string }>;
  groups: PaymentCenterEmployeeGroup[];
  stats: {
    employeeCount: number;
    readyEmployeeCount: number;
    reimbursementUnpaidTotal: number;
    addonUnpaidTotal: number;
    approvedOvertimeTotal: number;
    temporaryTransferTotal: number;
    processedEmployeeCount: number;
  };
  paidReceipts: Array<{
    id: string;
    receiptNumber: string;
    employeeId: string;
    employeeName: string;
    periodLabel: string;
    transferDate: string;
    totalTransfer: number;
    confirmedByName: string;
  }>;
};

const PAYMENT_STATUS_FILTERS = new Set<PaymentCenterStatusFilter>([
  "PROCESS",
  "READY",
  "PAID",
  "ISSUE",
  "CANCELED",
]);
export const OVERTIME_BRAND_REQUIRED_FROM_DATE = "2026-08-18";
const OVERTIME_BRAND_REQUIRED_FROM = new Date(`${OVERTIME_BRAND_REQUIRED_FROM_DATE}T00:00:00.000Z`);

export function isPaymentCenterStatusFilter(value: string): value is PaymentCenterStatusFilter {
  return PAYMENT_STATUS_FILTERS.has(value as PaymentCenterStatusFilter);
}

export function isOvertimeBrandRequiredForPayment(date: Date) {
  return date.getTime() >= OVERTIME_BRAND_REQUIRED_FROM.getTime();
}

function normalizeSingleParam(value?: string | string[] | null) {
  return typeof value === "string" ? value.trim() : "";
}

export function resolvePaymentCenterFilters(
  searchParams?: Record<string, string | string[] | undefined>,
): PaymentCenterFilters & { startDateValue: Date; endDateValue: Date; isValidPeriod: boolean; periodError: string | null } {
  const presetParam = normalizeSingleParam(searchParams?.preset);
  const startParam = normalizeSingleParam(searchParams?.start);
  const endParam = normalizeSingleParam(searchParams?.end);
  const selectedPeriod = resolveMonitoringPeriod({
    preset: presetParam,
    startDate: startParam,
    endDate: endParam,
  });
  const brandParam = normalizeSingleParam(searchParams?.brand);
  const statusParam = normalizeSingleParam(searchParams?.status);

  return {
    preset: selectedPeriod.preset,
    startDate: selectedPeriod.startDateInput,
    endDate: selectedPeriod.endDateInput,
    startDateValue: selectedPeriod.startDate,
    endDateValue: selectedPeriod.endDate,
    isValidPeriod: selectedPeriod.isValid,
    periodError: selectedPeriod.errorMessage,
    employeeId: normalizeSingleParam(searchParams?.employee),
    brand: isBillingBrand(brandParam) ? brandParam : "ALL",
    status: isPaymentCenterStatusFilter(statusParam) ? statusParam : "PROCESS",
    search: normalizeSingleParam(searchParams?.q).slice(0, 80),
  };
}

function statusMatchesFilter(item: PaymentCenterItem, filter: PaymentCenterStatusFilter) {
  const isRejectedOvertime =
    item.type === "OVERTIME" && item.approvalStatus === AttendanceOvertimeStatus.REJECTED;

  if (filter === "READY") return item.selectable;
  if (filter === "PAID") return item.paymentStatus === "PAID";
  if (filter === "ISSUE") {
    return (
      item.paymentStatus !== "PAID" &&
      item.cancellationStatus !== "CANCELED" &&
      !isRejectedOvertime &&
      !item.selectable
    );
  }
  if (filter === "CANCELED") return item.cancellationStatus === "CANCELED" || isRejectedOvertime;
  return item.paymentStatus !== "PAID" && item.cancellationStatus !== "CANCELED" && !isRejectedOvertime;
}

function sumItems(items: PaymentCenterItem[]) {
  return items.reduce((sum, item) => sum + item.amount, 0);
}

function buildBrandTotals(items: PaymentCenterItem[]) {
  const totals = new Map<string, number>();

  items.forEach((item) => {
    totals.set(item.brandLabel, (totals.get(item.brandLabel) ?? 0) + item.amount);
  });

  return Array.from(totals.entries())
    .map(([brandLabel, amount]) => ({ brandLabel, amount }))
    .sort((a, b) => a.brandLabel.localeCompare(b.brandLabel));
}

function describeEmployeeStatus(input: {
  selectableItemCount: number;
  issueCount: number;
  paidItemCount: number;
  canceledItemCount: number;
  itemCount: number;
  pendingOvertimeCount: number;
  missingBrandCount: number;
}) {
  if (input.selectableItemCount > 0 && input.issueCount === 0) {
    return { label: "Siap Dibayar", tone: "success" as const };
  }

  if (input.pendingOvertimeCount > 0) {
    return {
      label: `${input.pendingOvertimeCount} Lembur Belum Disetujui`,
      tone: "warning" as const,
    };
  }

  if (input.missingBrandCount > 0) {
    return { label: "Brand Belum Diisi", tone: "warning" as const };
  }

  if (input.itemCount > 0 && input.paidItemCount === input.itemCount) {
    return { label: "Sudah Dibayar", tone: "default" as const };
  }

  if (input.canceledItemCount > 0) {
    return { label: "Ada Data Dibatalkan", tone: "pending" as const };
  }

  return { label: "Tidak Ada Tagihan", tone: "default" as const };
}

export async function getPaymentCenterData(
  searchParams?: Record<string, string | string[] | undefined>,
): Promise<PaymentCenterData> {
  const filters = resolvePaymentCenterFilters(searchParams);
  const { start, endExclusive } = getInclusiveDateRange({
    startDate: filters.startDateValue,
    endDate: filters.endDateValue,
  });
  const employeeWhere = {
    role: UserRole.KARYAWAN,
    ...(filters.employeeId ? { id: filters.employeeId } : {}),
    ...(filters.search
      ? {
          name: {
            contains: filters.search,
            mode: "insensitive" as const,
          },
        }
      : {}),
  };
  const brandWhere =
    filters.brand === "ALL"
      ? {}
      : {
          brand: filters.brand,
        };
  const overtimeBrandWhere =
    filters.brand === "ALL"
      ? {}
      : {
          OR: [
            { overtimeWorkBrand: filters.brand },
            {
              overtimeBrandAllocations: {
                some: {
                  brand: filters.brand,
                },
              },
            },
          ],
        };

  const [employees, billingRows, overtimeRows, paidReceipts] = await Promise.all([
    prisma.user.findMany({
      where: employeeWhere,
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
    prisma.billingSubmission.findMany({
      where: {
        user: employeeWhere,
        transactionDate: { gte: start, lt: endExclusive },
        hiddenFromOwner: false,
        ...brandWhere,
      },
      orderBy: [{ transactionDate: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        userId: true,
        billingType: true,
        transactionDate: true,
        reimbursementAmount: true,
        addonWorkType: true,
        addonQuantity: true,
        addonUnitRate: true,
        addonTotal: true,
        brand: true,
        description: true,
        telegramStatus: true,
        status: true,
        isPaid: true,
        paymentReceiptItem: {
          select: {
            receiptId: true,
            receipt: { select: { receiptNumber: true } },
          },
        },
      },
    }),
    prisma.attendance.findMany({
      where: {
        user: employeeWhere,
        date: { gte: start, lt: endExclusive },
        overtimeStatus: { not: AttendanceOvertimeStatus.NONE },
        overtimeCalculatedMinutes: { gt: 0 },
        ...overtimeBrandWhere,
      },
      orderBy: [{ date: "asc" }],
      select: {
        id: true,
        userId: true,
        date: true,
        checkIn: true,
        checkOut: true,
        administrativeCheckOutAt: true,
        overtimeApprovedMinutes: true,
        overtimeStatus: true,
        overtimeWorkBrand: true,
        overtimeWorkDescription: true,
        overtimeCancellationReason: true,
        paymentReceiptItem: {
          select: {
            receiptId: true,
            receipt: { select: { receiptNumber: true } },
          },
        },
      },
    }),
    prisma.paymentReceipt.findMany({
      where: {
        status: PaymentReceiptStatus.PAID,
        periodStart: { lte: filters.endDateValue },
        periodEnd: { gte: filters.startDateValue },
        ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
      },
      orderBy: [{ transferDate: "desc" }, { createdAt: "desc" }],
      take: filters.employeeId ? 2 : 80,
      select: {
        id: true,
        receiptNumber: true,
        employeeId: true,
        periodStart: true,
        periodEnd: true,
        transferDate: true,
        totalTransfer: true,
        employee: { select: { name: true } },
        confirmedBy: { select: { name: true } },
      },
    }),
  ]);

  const groups = new Map<string, PaymentCenterEmployeeGroup>();

  employees.forEach((employee) => {
    groups.set(employee.id, {
      employeeId: employee.id,
      employeeName: employee.name,
      employeeEmail: employee.email,
      reimbursement: { count: 0, total: 0, items: [] },
      addon: { count: 0, total: 0, items: [] },
      overtime: { count: 0, total: 0, minutes: 0, items: [] },
      selectedDefaultItemKeys: [],
      selectedDefaultTotal: 0,
      selectedDefaultBrandTotals: [],
      totalTransfer: 0,
      selectableItemCount: 0,
      issueCount: 0,
      paidItemCount: 0,
      canceledItemCount: 0,
      statusLabel: "Tidak Ada Tagihan",
      statusTone: "default",
    });
  });

  billingRows.forEach((row) => {
    const group = groups.get(row.userId);
    if (!group) return;

    const isAddon = row.billingType === BillingSubmissionType.ADD_ON;
    const amount = isAddon ? row.addonTotal ?? 0 : row.reimbursementAmount ?? 0;
    const isCanceled = row.status === BillingSubmissionStatus.CANCELED;
    const isPaid = row.isPaid || !!row.paymentReceiptItem;
    const selectable = !isCanceled && !isPaid && amount > 0;
    const item: PaymentCenterItem = {
      key: `billing:${row.id}`,
      sourceId: row.id,
      type: isAddon ? "ADD_ON" : "REIMBURSEMENT",
      label: isAddon && row.addonWorkType ? getAddonWorkTypeLabel(row.addonWorkType) : "Reimburst",
      date: formatDateInput(row.transactionDate),
      brand: row.brand,
      brandLabel: getBillingBrandLabel(row.brand),
      description: row.description,
      amount,
      quantity: row.addonQuantity,
      unitRate: isAddon ? row.addonUnitRate : null,
      overtimeMinutes: null,
      timeRange: null,
      approvalStatus: isCanceled ? "Dibatalkan" : "Valid",
      paymentStatus: isPaid ? "PAID" : "UNPAID",
      cancellationStatus: isCanceled ? "CANCELED" : "ACTIVE",
      telegramStatus: row.telegramStatus,
      receiptId: row.paymentReceiptItem?.receiptId ?? null,
      receiptNumber: row.paymentReceiptItem?.receipt.receiptNumber ?? null,
      selectable,
      disabledReason: selectable
        ? ""
        : isCanceled
          ? "Data dibatalkan."
          : isPaid
            ? "Sudah dibayar."
            : "Nominal belum valid.",
    };

    if (!statusMatchesFilter(item, filters.status)) return;

    const bucket = isAddon ? group.addon : group.reimbursement;
    bucket.items.push(item);
    bucket.count += 1;
    bucket.total += item.amount;
  });

  overtimeRows.forEach((row) => {
    const group = groups.get(row.userId);
    if (!group) return;

    const approvedMinutes = row.overtimeApprovedMinutes ?? 0;
    const amount = calculateOvertimeAmount(approvedMinutes);
    const isPaid = !!row.paymentReceiptItem;
    const isCanceled = row.overtimeStatus === AttendanceOvertimeStatus.CANCELED;
    const isRejected = row.overtimeStatus === AttendanceOvertimeStatus.REJECTED;
    const isApproved =
      row.overtimeStatus === AttendanceOvertimeStatus.APPROVED ||
      row.overtimeStatus === AttendanceOvertimeStatus.PARTIALLY_APPROVED;
    const isBrandRequired = isOvertimeBrandRequiredForPayment(row.date);
    const hasBrand = !!row.overtimeWorkBrand;
    const selectable =
      isApproved && approvedMinutes > 0 && (hasBrand || !isBrandRequired) && !isPaid && !isCanceled;
    const item: PaymentCenterItem = {
      key: `overtime:${row.id}`,
      sourceId: row.id,
      type: "OVERTIME",
      label: "Lembur",
      date: formatDateInput(row.date),
      brand: row.overtimeWorkBrand,
      brandLabel: row.overtimeWorkBrand
        ? getBillingBrandLabel(row.overtimeWorkBrand)
        : isBrandRequired
          ? "Brand Belum Diisi"
          : "Brand Belum Diisi (Legacy)",
      description: row.overtimeWorkDescription ?? "-",
      amount,
      quantity: null,
      unitRate: OVERTIME_HOURLY_RATE,
      overtimeMinutes: approvedMinutes,
      timeRange: `${formatTime(row.checkIn)} - ${formatTime(row.administrativeCheckOutAt ?? row.checkOut)}`,
      approvalStatus: row.overtimeStatus ?? "Belum diproses",
      paymentStatus: isPaid ? "PAID" : "UNPAID",
      cancellationStatus: isCanceled ? "CANCELED" : "ACTIVE",
      telegramStatus: null,
      receiptId: row.paymentReceiptItem?.receiptId ?? null,
      receiptNumber: row.paymentReceiptItem?.receipt.receiptNumber ?? null,
      selectable,
      disabledReason: selectable
        ? ""
        : isCanceled
          ? "Lembur dibatalkan."
          : isRejected
            ? "Lembur ditolak."
          : isPaid
            ? "Sudah dibayar."
            : !isApproved
              ? "Lembur belum disetujui."
            : !hasBrand && isBrandRequired
                ? "Brand penanggung belum diisi."
                : "Durasi lembur belum valid.",
    };

    if (!statusMatchesFilter(item, filters.status)) return;

    group.overtime.items.push(item);
    group.overtime.count += 1;
    group.overtime.total += item.amount;
    group.overtime.minutes += approvedMinutes;
  });

  const resolvedGroups = Array.from(groups.values())
    .map((group) => {
      const allItems = [
        ...group.reimbursement.items,
        ...group.addon.items,
        ...group.overtime.items,
      ];
      const selectedItems = allItems.filter((item) => item.selectable);
      const pendingOvertimeCount = group.overtime.items.filter(
        (item) =>
          !item.selectable &&
          item.paymentStatus !== "PAID" &&
          item.cancellationStatus !== "CANCELED" &&
          item.approvalStatus !== AttendanceOvertimeStatus.REJECTED &&
          item.disabledReason.includes("belum disetujui"),
      ).length;
      const missingBrandCount = group.overtime.items.filter((item) =>
        item.disabledReason.includes("Brand"),
      ).length;
      const paidItemCount = allItems.filter((item) => item.paymentStatus === "PAID").length;
      const canceledItemCount = allItems.filter((item) => item.cancellationStatus === "CANCELED").length;
      const issueCount = allItems.filter(
        (item) =>
          !item.selectable &&
          item.paymentStatus !== "PAID" &&
          item.cancellationStatus !== "CANCELED" &&
          !(item.type === "OVERTIME" && item.approvalStatus === AttendanceOvertimeStatus.REJECTED),
      ).length;
      const status = describeEmployeeStatus({
        selectableItemCount: selectedItems.length,
        issueCount,
        paidItemCount,
        canceledItemCount,
        itemCount: allItems.length,
        pendingOvertimeCount,
        missingBrandCount,
      });

      return {
        ...group,
        selectedDefaultItemKeys: selectedItems.map((item) => item.key),
        selectedDefaultTotal: sumItems(selectedItems),
        selectedDefaultBrandTotals: buildBrandTotals(selectedItems),
        totalTransfer: group.reimbursement.total + group.addon.total + group.overtime.total,
        selectableItemCount: selectedItems.length,
        issueCount,
        paidItemCount,
        canceledItemCount,
        statusLabel: status.label,
        statusTone: status.tone,
      };
    })
    .filter((group) =>
      group.reimbursement.count + group.addon.count + group.overtime.count > 0 ||
      !!filters.employeeId,
    );

  const selectableItems = resolvedGroups.flatMap((group) => [
    ...group.reimbursement.items,
    ...group.addon.items,
    ...group.overtime.items,
  ]).filter((item) => item.selectable);

  return {
    filters: {
      preset: filters.preset,
      startDate: filters.startDate,
      endDate: filters.endDate,
      employeeId: filters.employeeId,
      brand: filters.brand,
      status: filters.status,
      search: filters.search,
    },
    periodLabel: formatMonitoringPeriodLabel(filters.startDateValue, filters.endDateValue),
    employeeOptions: employees.map((employee) => ({ id: employee.id, name: employee.name })),
    brandOptions: Object.values(BillingBrand).map((brand) => ({
      value: brand,
      label: getBillingBrandLabel(brand),
    })),
    groups: resolvedGroups,
    stats: {
      employeeCount: resolvedGroups.length,
      readyEmployeeCount: resolvedGroups.filter((group) => group.selectableItemCount > 0 && group.issueCount === 0).length,
      reimbursementUnpaidTotal: selectableItems
        .filter((item) => item.type === "REIMBURSEMENT")
        .reduce((sum, item) => sum + item.amount, 0),
      addonUnpaidTotal: selectableItems
        .filter((item) => item.type === "ADD_ON")
        .reduce((sum, item) => sum + item.amount, 0),
      approvedOvertimeTotal: selectableItems
        .filter((item) => item.type === "OVERTIME")
        .reduce((sum, item) => sum + item.amount, 0),
      temporaryTransferTotal: selectableItems.reduce((sum, item) => sum + item.amount, 0),
      processedEmployeeCount: paidReceipts.length,
    },
    paidReceipts: paidReceipts.map((receipt) => ({
      id: receipt.id,
      receiptNumber: receipt.receiptNumber,
      employeeId: receipt.employeeId,
      employeeName: receipt.employee.name,
      periodLabel: `${formatDateInput(receipt.periodStart)} - ${formatDateInput(receipt.periodEnd)}`,
      transferDate: formatDateInput(receipt.transferDate),
      totalTransfer: receipt.totalTransfer,
      confirmedByName: receipt.confirmedBy.name,
    })),
  };
}
