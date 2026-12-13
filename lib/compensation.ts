import { BillingSubmissionStatus, BillingSubmissionType, PayScheme, UserRole } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getMonthBounds, roundNumber } from "@/lib/utils";

export const PAID_DAY_FULL = 100;
export const PAID_DAY_HALF = 50;
export const PAID_DAY_NONE = 0;

export type CompensationRecordItem = {
  id: string;
  userId: string;
  payScheme: PayScheme;
  monthlySalary: number | null;
  dailyRate: number | null;
  effectiveFrom: Date;
  effectiveUntil: Date | null;
  createdAt: Date;
  createdByName: string | null;
};

export type EmployeeCompensationSummary = {
  userId: string;
  userName: string;
  current: CompensationRecordItem | null;
  history: CompensationRecordItem[];
};

export type EarningSummary = {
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

export function shouldIncludeBillingSubmissionInRunningPayroll(input: {
  status: BillingSubmissionStatus;
  isPaid: boolean;
  paymentReceiptItem?: unknown | null;
}) {
  return input.status === BillingSubmissionStatus.ACTIVE && !input.isPaid && !input.paymentReceiptItem;
}

function mapCompensationRecord(row: {
  id: string;
  userId: string;
  payScheme: PayScheme;
  monthlySalary: number | null;
  dailyRate: number | null;
  effectiveFrom: Date;
  effectiveUntil: Date | null;
  createdAt: Date;
  createdBy?: {
    name: string;
  } | null;
}): CompensationRecordItem {
  return {
    id: row.id,
    userId: row.userId,
    payScheme: row.payScheme,
    monthlySalary: row.monthlySalary,
    dailyRate: row.dailyRate,
    effectiveFrom: row.effectiveFrom,
    effectiveUntil: row.effectiveUntil,
    createdAt: row.createdAt,
    createdByName: row.createdBy?.name ?? null,
  };
}

function subtractOneDay(date: Date) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() - 1);
  return copy;
}

function resolvePaidDayUnits(value: number | null, hasAttendance: boolean) {
  if (value === PAID_DAY_FULL || value === PAID_DAY_HALF || value === PAID_DAY_NONE) {
    return value;
  }

  return hasAttendance ? PAID_DAY_FULL : PAID_DAY_NONE;
}

function findCompensationInList(records: CompensationRecordItem[], date: Date) {
  return (
    records.find(
      (record) =>
        record.effectiveFrom <= date &&
        (!record.effectiveUntil || record.effectiveUntil >= date),
    ) ?? null
  );
}

export function formatPaidDayUnits(units: number) {
  if (units === PAID_DAY_FULL) {
    return "1 Hari";
  }

  if (units === PAID_DAY_HALF) {
    return "0,5 Hari";
  }

  return "0 Hari";
}

export function isValidPaidDayUnits(value: number) {
  return value === PAID_DAY_FULL || value === PAID_DAY_HALF || value === PAID_DAY_NONE;
}

export async function getEmployeeCompensationSummaries(): Promise<EmployeeCompensationSummary[]> {
  const today = new Date();
  const users = await prisma.user.findMany({
    where: {
      role: UserRole.KARYAWAN,
    },
    orderBy: {
      name: "asc",
    },
    select: {
      id: true,
      name: true,
      compensationRecords: {
        orderBy: {
          effectiveFrom: "desc",
        },
        include: {
          createdBy: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  });

  return users.map((user) => {
    const history = user.compensationRecords.map(mapCompensationRecord);
    return {
      userId: user.id,
      userName: user.name,
      current:
        history.find(
          (record) =>
            record.effectiveFrom <= today &&
            (!record.effectiveUntil || record.effectiveUntil >= today),
        ) ??
        history[0] ??
        null,
      history,
    };
  });
}

export async function getCompensationForDate(userId: string, date: Date) {
  const row = await prisma.employeeCompensation.findFirst({
    where: {
      userId,
      effectiveFrom: {
        lte: date,
      },
      OR: [
        {
          effectiveUntil: null,
        },
        {
          effectiveUntil: {
            gte: date,
          },
        },
      ],
    },
    orderBy: {
      effectiveFrom: "desc",
    },
  });

  return row ? mapCompensationRecord(row) : null;
}

export async function setEmployeeCompensation(input: {
  userId: string;
  payScheme: PayScheme;
  monthlySalary: number | null;
  dailyRate: number | null;
  effectiveFrom: Date;
  createdByUserId: string;
}) {
  const value =
    input.payScheme === PayScheme.MONTHLY ? input.monthlySalary ?? 0 : input.dailyRate ?? 0;

  if (!Number.isInteger(value) || value < 0) {
    throw new Error("NOMINAL_TIDAK_VALID");
  }

  return prisma.$transaction(async (tx) => {
    const employee = await tx.user.findUnique({
      where: {
        id: input.userId,
      },
      select: {
        id: true,
        role: true,
      },
    });

    if (!employee || employee.role !== UserRole.KARYAWAN) {
      throw new Error("KARYAWAN_TIDAK_DITEMUKAN");
    }

    const overlapping = await tx.employeeCompensation.findMany({
      where: {
        userId: input.userId,
        effectiveFrom: {
          lt: input.effectiveFrom,
        },
        OR: [
          {
            effectiveUntil: null,
          },
          {
            effectiveUntil: {
              gte: input.effectiveFrom,
            },
          },
        ],
      },
      orderBy: {
        effectiveFrom: "desc",
      },
    });

    for (const record of overlapping) {
      await tx.employeeCompensation.update({
        where: {
          id: record.id,
        },
        data: {
          effectiveUntil: subtractOneDay(input.effectiveFrom),
        },
      });
    }

    const sameStart = await tx.employeeCompensation.findFirst({
      where: {
        userId: input.userId,
        effectiveFrom: input.effectiveFrom,
      },
      select: {
        id: true,
      },
    });

    const nextRecord = await tx.employeeCompensation.findFirst({
      where: {
        userId: input.userId,
        effectiveFrom: {
          gt: input.effectiveFrom,
        },
      },
      orderBy: {
        effectiveFrom: "asc",
      },
      select: {
        effectiveFrom: true,
      },
    });

    const data = {
      payScheme: input.payScheme,
      monthlySalary: input.payScheme === PayScheme.MONTHLY ? input.monthlySalary ?? 0 : null,
      dailyRate: input.payScheme === PayScheme.DAILY ? input.dailyRate ?? 0 : null,
      effectiveUntil: nextRecord ? subtractOneDay(nextRecord.effectiveFrom) : null,
      createdByUserId: input.createdByUserId,
    };

    if (sameStart) {
      return tx.employeeCompensation.update({
        where: {
          id: sameStart.id,
        },
        data,
      });
    }

    return tx.employeeCompensation.create({
      data: {
        userId: input.userId,
        effectiveFrom: input.effectiveFrom,
        ...data,
      },
    });
  });
}

export async function getMonthlyEarningSummary(input: {
  userId: string;
  year: number;
  month: number;
  overtimeAmount?: number;
}): Promise<EarningSummary | null> {
  const { start, end } = getMonthBounds(input.year, input.month);
  const user = await prisma.user.findUnique({
    where: {
      id: input.userId,
    },
    select: {
      id: true,
      name: true,
      role: true,
    },
  });

  if (!user || user.role !== UserRole.KARYAWAN) {
    return null;
  }

  const compensationRows = await prisma.employeeCompensation.findMany({
    where: {
      userId: input.userId,
      effectiveFrom: {
        lt: end,
      },
      OR: [
        {
          effectiveUntil: null,
        },
        {
          effectiveUntil: {
            gte: start,
          },
        },
      ],
    },
    orderBy: {
      effectiveFrom: "desc",
    },
    include: {
      createdBy: {
        select: {
          name: true,
        },
      },
    },
  });
  const compensationHistory = compensationRows.map(mapCompensationRecord);
  const compensationAtStart = findCompensationInList(compensationHistory, start);
  const now = new Date();
  const summaryDate = now >= start && now < end ? now : start;
  const activeCompensation =
    findCompensationInList(compensationHistory, summaryDate) ??
    compensationAtStart ??
    compensationHistory[0] ??
    null;
  const compensation = compensationAtStart ?? {
    payScheme: PayScheme.MONTHLY,
    monthlySalary: 0,
    dailyRate: null,
  };
  const displayCompensation = activeCompensation ?? compensation;

  const [attendanceRows, monthlyAddOns, monthlyReimbursements] = await Promise.all([
    prisma.attendance.findMany({
      where: {
        userId: input.userId,
        date: {
          gte: start,
          lt: end,
        },
      },
      select: {
        date: true,
        checkIn: true,
        attendancePayValue: true,
      },
      orderBy: {
        date: "asc",
      },
    }),
    prisma.billingSubmission.findMany({
      where: {
        userId: input.userId,
        billingType: BillingSubmissionType.ADD_ON,
        status: BillingSubmissionStatus.ACTIVE,
        transactionDate: {
          gte: start,
          lt: end,
        },
      },
      select: {
        addonTotal: true,
      },
    }),
    prisma.billingSubmission.findMany({
      where: {
        userId: input.userId,
        billingType: BillingSubmissionType.REIMBURSEMENT,
        status: BillingSubmissionStatus.ACTIVE,
        transactionDate: {
          gte: start,
          lt: end,
        },
      },
      select: {
        reimbursementAmount: true,
      },
    }),
  ]);

  let paidDayUnits = 0;
  let dailyBasePay = 0;
  const hasDailyCompensationInMonth = compensationHistory.some(
    (record) => record.payScheme === PayScheme.DAILY,
  );

  if (hasDailyCompensationInMonth) {
    for (const row of attendanceRows) {
      const record = findCompensationInList(compensationHistory, row.date);
      const dailyRate = record?.payScheme === PayScheme.DAILY ? record.dailyRate ?? 0 : 0;
      const units = resolvePaidDayUnits(row.attendancePayValue, Boolean(row.checkIn));

      paidDayUnits += units;
      dailyBasePay += (dailyRate * units) / 100;
    }
  }

  const monthlySalary =
    displayCompensation.payScheme === PayScheme.MONTHLY
      ? displayCompensation.monthlySalary ?? 0
      : 0;
  const dailyRate =
    displayCompensation.payScheme === PayScheme.DAILY ? displayCompensation.dailyRate ?? 0 : 0;
  const basePay =
    displayCompensation.payScheme === PayScheme.MONTHLY
      ? monthlySalary + Math.round(dailyBasePay)
      : Math.round(dailyBasePay);
  const addonAmount = monthlyAddOns.reduce((sum, row) => sum + (row.addonTotal ?? 0), 0);
  const reimbursementAmount = monthlyReimbursements.reduce(
    (sum, row) => sum + (row.reimbursementAmount ?? 0),
    0,
  );
  const overtimeAmount = input.overtimeAmount ?? 0;
  const totalEarning = basePay + overtimeAmount + addonAmount;

  return {
    userId: user.id,
    userName: user.name,
    month: input.month,
    year: input.year,
    payScheme: displayCompensation.payScheme,
    monthlySalary,
    dailyRate,
    paidDayUnits,
    paidDays: roundNumber(paidDayUnits / 100, 2),
    basePay,
    overtimeAmount,
    addonAmount,
    totalEarning,
    reimbursementAmount,
    transferEstimate: basePay,
  };
}
