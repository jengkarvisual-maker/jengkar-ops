import {
  AttendanceOvertimeStatus,
  BillingSubmissionStatus,
  BillingSubmissionType,
  PaymentReceiptItemType,
  PaymentReceiptStatus,
  Prisma,
  UserRole,
} from "@prisma/client";

import {
  getAddonWorkTypeLabel,
  getAddonWorkUnit,
  getBillingBrandLabel,
} from "@/lib/billing-submissions";
import { getInclusiveDateRange } from "@/lib/monitoring-period";
import { prisma } from "@/lib/prisma";
import { buildActiveKaryawanWhere } from "@/lib/user-archiving";
import { formatDateInput, getAppDateParts } from "@/lib/utils";

export const OVERTIME_HOURLY_RATE = 10_500;

export type PaymentReceiptEligibilitySummary = {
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

export function calculateOvertimeAmount(minutes: number) {
  return Math.round((minutes * OVERTIME_HOURLY_RATE) / 60);
}

async function getEligibleReceiptRows(input: {
  employeeId: string;
  startDate: Date;
  endDate: Date;
  tx?: Prisma.TransactionClient;
}) {
  const { start, endExclusive } = getInclusiveDateRange(input);
  const client = input.tx ?? prisma;

  const [employee, billingRows, overtimeRows] = await Promise.all([
    client.user.findFirst({
      where: {
        id: input.employeeId,
        ...(await buildActiveKaryawanWhere(input.employeeId)),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    }),
    client.billingSubmission.findMany({
      where: {
        userId: input.employeeId,
        status: BillingSubmissionStatus.ACTIVE,
        isPaid: false,
        hiddenFromOwner: false,
        transactionDate: {
          gte: start,
          lt: endExclusive,
        },
        paymentReceiptItem: null,
      },
      orderBy: [{ transactionDate: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        billingType: true,
        transactionDate: true,
        reimbursementAmount: true,
        addonWorkType: true,
        addonQuantity: true,
        addonUnitRate: true,
        addonTotal: true,
        brand: true,
        description: true,
      },
    }),
    client.attendance.findMany({
      where: {
        userId: input.employeeId,
        date: {
          gte: start,
          lt: endExclusive,
        },
        overtimeStatus: {
          in: [AttendanceOvertimeStatus.APPROVED, AttendanceOvertimeStatus.PARTIALLY_APPROVED],
        },
        overtimeApprovedMinutes: {
          gt: 0,
        },
        paymentReceiptItem: null,
      },
      orderBy: [{ date: "asc" }],
      select: {
        id: true,
        date: true,
        checkIn: true,
        checkOut: true,
        administrativeCheckOutAt: true,
        overtimeApprovedMinutes: true,
        overtimeStatus: true,
        overtimeWorkBrand: true,
        overtimeWorkDescription: true,
      },
    }),
  ]);

  return {
    employee,
    billingRows,
    overtimeRows,
  };
}

export async function buildPaymentReceiptEligibilitySummary(input: {
  employeeId?: string | null;
  employeeName?: string | null;
  periodLabel: string;
  startDate: Date;
  endDate: Date;
  isValidPeriod: boolean;
  periodError?: string | null;
}): Promise<PaymentReceiptEligibilitySummary> {
  if (!input.employeeId) {
    return {
      employeeName: null,
      periodLabel: input.periodLabel,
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
      disabledReason: "Pilih satu karyawan untuk membuat tanda terima.",
    };
  }

  if (!input.isValidPeriod) {
    return {
      employeeName: input.employeeName ?? null,
      periodLabel: input.periodLabel,
      reimbursementUnpaidTotal: 0,
      reimbursementItemCount: 0,
      addonUnpaidTotal: 0,
      addonItemCount: 0,
      approvedOvertimeMinutes: 0,
      overtimeItemCount: 0,
      overtimeAmount: 0,
      transferTotal: 0,
      statusLabel: "Periode tidak valid",
      canCreateReceipt: false,
      disabledReason: input.periodError ?? "Periode tanggal belum valid.",
    };
  }

  const { billingRows, overtimeRows } = await getEligibleReceiptRows({
    employeeId: input.employeeId,
    startDate: input.startDate,
    endDate: input.endDate,
  });
  const reimbursementRows = billingRows.filter(
    (row) => row.billingType === BillingSubmissionType.REIMBURSEMENT,
  );
  const addonRows = billingRows.filter((row) => row.billingType === BillingSubmissionType.ADD_ON);
  const reimbursementUnpaidTotal = reimbursementRows.reduce(
    (sum, row) => sum + (row.reimbursementAmount ?? 0),
    0,
  );
  const addonUnpaidTotal = addonRows.reduce((sum, row) => sum + (row.addonTotal ?? 0), 0);
  const approvedOvertimeMinutes = overtimeRows.reduce(
    (sum, row) => sum + (row.overtimeApprovedMinutes ?? 0),
    0,
  );
  const overtimeAmount = calculateOvertimeAmount(approvedOvertimeMinutes);
  const transferTotal = reimbursementUnpaidTotal + addonUnpaidTotal + overtimeAmount;
  const hasEligibleItems = billingRows.length > 0 || overtimeRows.length > 0;

  return {
    employeeName: input.employeeName ?? null,
    periodLabel: input.periodLabel,
    reimbursementUnpaidTotal,
    reimbursementItemCount: reimbursementRows.length,
    addonUnpaidTotal,
    addonItemCount: addonRows.length,
    approvedOvertimeMinutes,
    overtimeItemCount: overtimeRows.length,
    overtimeAmount,
    transferTotal,
    statusLabel: hasEligibleItems ? "Siap dibuat tanda terima" : "Tidak ada transaksi",
    canCreateReceipt: hasEligibleItems,
    disabledReason: hasEligibleItems
      ? ""
      : "Tidak ada transaksi yang memenuhi syarat pada periode ini.",
  };
}

async function generateReceiptNumber(tx: Prisma.TransactionClient, transferDate: Date) {
  const { year, month } = getAppDateParts(transferDate);
  const prefix = `RJ-OPS/TRM/${year}${`${month}`.padStart(2, "0")}`;
  const existingCount = await tx.paymentReceipt.count({
    where: {
      receiptNumber: {
        startsWith: prefix,
      },
    },
  });

  for (let offset = 1; offset <= 20; offset += 1) {
    const sequence = existingCount + offset;
    const receiptNumber = `${prefix}/${`${sequence}`.padStart(4, "0")}`;
    const existing = await tx.paymentReceipt.findUnique({
      where: {
        receiptNumber,
      },
      select: {
        id: true,
      },
    });

    if (!existing) {
      return receiptNumber;
    }
  }

  throw new Error("RECEIPT_NUMBER_UNAVAILABLE");
}

export async function createPaymentReceipt(input: {
  ownerId: string;
  ownerRole: UserRole;
  employeeId: string;
  startDate: Date;
  endDate: Date;
  selectedBillingSubmissionIds?: string[];
  selectedAttendanceIds?: string[];
  transferDate: Date;
  paymentMethod: string;
  referenceNumber: string | null;
  note: string | null;
}) {
  if (input.ownerRole !== UserRole.OWNER && input.ownerRole !== UserRole.ADMIN) {
    throw new Error("ONLY_OWNER");
  }

  return prisma.$transaction(async (tx) => {
    const selectedBillingSubmissionIds = new Set(input.selectedBillingSubmissionIds ?? []);
    const selectedAttendanceIds = new Set(input.selectedAttendanceIds ?? []);
    const shouldUseSelection =
      selectedBillingSubmissionIds.size > 0 || selectedAttendanceIds.size > 0;
    const { employee, billingRows: allBillingRows, overtimeRows: allOvertimeRows } = await getEligibleReceiptRows({
      employeeId: input.employeeId,
      startDate: input.startDate,
      endDate: input.endDate,
      tx,
    });
    const billingRows = shouldUseSelection
      ? allBillingRows.filter((row) => selectedBillingSubmissionIds.has(row.id))
      : allBillingRows;
    const overtimeRows = shouldUseSelection
      ? allOvertimeRows.filter((row) => selectedAttendanceIds.has(row.id))
      : allOvertimeRows;

    if (!employee || employee.role !== UserRole.KARYAWAN) {
      throw new Error("EMPLOYEE_NOT_FOUND");
    }

    if (
      shouldUseSelection &&
      (billingRows.length !== selectedBillingSubmissionIds.size ||
        overtimeRows.length !== selectedAttendanceIds.size)
    ) {
      throw new Error("SELECTED_ITEMS_CHANGED");
    }

    if (billingRows.length === 0 && overtimeRows.length === 0) {
      throw new Error("NO_ELIGIBLE_ITEMS");
    }

    const reimbursementSubtotal = billingRows.reduce(
      (sum, row) =>
        row.billingType === BillingSubmissionType.REIMBURSEMENT
          ? sum + (row.reimbursementAmount ?? 0)
          : sum,
      0,
    );
    const addonSubtotal = billingRows.reduce(
      (sum, row) =>
        row.billingType === BillingSubmissionType.ADD_ON ? sum + (row.addonTotal ?? 0) : sum,
      0,
    );
    const overtimeApprovedMinutes = overtimeRows.reduce(
      (sum, row) => sum + (row.overtimeApprovedMinutes ?? 0),
      0,
    );
    const overtimeSubtotal = calculateOvertimeAmount(overtimeApprovedMinutes);
    const totalTransfer = reimbursementSubtotal + addonSubtotal + overtimeSubtotal;
    const receiptNumber = await generateReceiptNumber(tx, input.transferDate);

    const receipt = await tx.paymentReceipt.create({
      data: {
        receiptNumber,
        employeeId: employee.id,
        employeeSnapshot: {
          id: employee.id,
          name: employee.name,
          email: employee.email,
        },
        periodStart: input.startDate,
        periodEnd: input.endDate,
        transferDate: input.transferDate,
        paymentMethod: input.paymentMethod,
        referenceNumber: input.referenceNumber,
        note: input.note,
        reimbursementSubtotal,
        addonSubtotal,
        overtimeApprovedMinutes,
        overtimeHourlyRate: OVERTIME_HOURLY_RATE,
        overtimeSubtotal,
        totalTransfer,
        status: PaymentReceiptStatus.PAID,
        confirmedByUserId: input.ownerId,
        items: {
          create: [
            ...billingRows.map((row) => {
              const isAddon = row.billingType === BillingSubmissionType.ADD_ON;
              return {
                itemType: isAddon
                  ? PaymentReceiptItemType.ADD_ON
                  : PaymentReceiptItemType.REIMBURSEMENT,
                billingSubmissionId: row.id,
                itemDate: row.transactionDate,
                title: isAddon && row.addonWorkType
                  ? getAddonWorkTypeLabel(row.addonWorkType)
                  : "Reimburst",
                brand: getBillingBrandLabel(row.brand),
                description: row.description,
                quantity: row.addonQuantity,
                unitRate: isAddon ? row.addonUnitRate : null,
                amount: isAddon ? row.addonTotal ?? 0 : row.reimbursementAmount ?? 0,
                snapshot: {
                  id: row.id,
                  billingType: row.billingType,
                  transactionDate: formatDateInput(row.transactionDate),
                  brand: row.brand,
                  description: row.description,
                  addonWorkType: row.addonWorkType,
                  addonWorkTypeLabel: row.addonWorkType ? getAddonWorkTypeLabel(row.addonWorkType) : null,
                  addonUnit: row.addonWorkType ? getAddonWorkUnit(row.addonWorkType) : null,
                  addonQuantity: row.addonQuantity,
                  addonUnitRate: row.addonUnitRate,
                  amount: isAddon ? row.addonTotal ?? 0 : row.reimbursementAmount ?? 0,
                },
              };
            }),
            ...overtimeRows.map((row) => {
              const minutes = row.overtimeApprovedMinutes ?? 0;
              return {
                itemType: PaymentReceiptItemType.OVERTIME,
                attendanceId: row.id,
                itemDate: row.date,
                title: "Lembur disetujui",
                brand: row.overtimeWorkBrand ? getBillingBrandLabel(row.overtimeWorkBrand) : "Brand belum diisi",
                description: row.overtimeWorkDescription ?? "Lembur approved Owner/PIC",
                unitRate: OVERTIME_HOURLY_RATE,
                amount: calculateOvertimeAmount(minutes),
                overtimeMinutes: minutes,
                snapshot: {
                  id: row.id,
                  date: formatDateInput(row.date),
                  checkIn: row.checkIn?.toISOString() ?? null,
                  checkOut: row.administrativeCheckOutAt?.toISOString() ?? row.checkOut?.toISOString() ?? null,
                  overtimeApprovedMinutes: minutes,
                  overtimeStatus: row.overtimeStatus,
                  overtimeWorkBrand: row.overtimeWorkBrand,
                  overtimeWorkBrandLabel: row.overtimeWorkBrand ? getBillingBrandLabel(row.overtimeWorkBrand) : "Brand belum diisi",
                  overtimeWorkDescription: row.overtimeWorkDescription,
                  overtimeHourlyRate: OVERTIME_HOURLY_RATE,
                  amount: calculateOvertimeAmount(minutes),
                },
              };
            }),
          ],
        },
      },
      select: {
        id: true,
        receiptNumber: true,
      },
    });

    if (billingRows.length > 0) {
      await tx.billingSubmission.updateMany({
        where: {
          id: {
            in: billingRows.map((row) => row.id),
          },
          isPaid: false,
        },
        data: {
          isPaid: true,
          paidAt: input.transferDate,
          paidByUserId: input.ownerId,
        },
      });
    }

    return receipt;
  });
}
