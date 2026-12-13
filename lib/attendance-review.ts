import {
  AttendanceAuditSource,
  AttendanceOvertimeStatus,
  AttendanceRequestStatus,
  AttendanceRuleVersion,
  AttendanceStatus,
  BillingBrand,
  CancellationReason,
  Prisma,
  UserRole,
} from "@prisma/client";

import {
  buildAttendanceV2Snapshot,
  calculateEveningOvertimeMinutes,
  calculateRoundedOvertimeMinutes,
  canRequestMissingCheckoutCorrection,
  classifyDepartureStatus,
  getAttendanceRuleVersionForDate,
} from "@/lib/attendance-v2";
import { getInclusiveDateRange } from "@/lib/monitoring-period";
import { prisma } from "@/lib/prisma";
import { addDays, formatDateInput, getAppDateParts, getAppTimeOnDate, getMonthBounds, startOfDay } from "@/lib/utils";

export type AttendanceReviewSummary = {
  missingCheckoutCount: number;
  correctionRequestCount: number;
  pendingReviewCount: number;
  approvedCount: number;
  rejectedCount: number;
  approvedMinutesTotal: number;
};

export type AttendanceVerificationRow = {
  attendanceId: string;
  userId: string;
  name: string;
  email: string;
  date: Date;
  checkIn: Date | null;
  checkOut: Date | null;
  administrativeCheckOutAt: Date | null;
  arrivalStatus: string | null;
  departureStatus: string | null;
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
  latestRequest: {
    id: string;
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
    employeeName: string;
  } | null;
};

function normalizeJsonEnumValue<T extends string>(value: Prisma.JsonValue | null | undefined) {
  return typeof value === "string" ? (value as T) : null;
}

function buildAuditPayload(attendance: {
  id: string;
  checkIn: Date | null;
  checkOut: Date | null;
  administrativeCheckOutAt: Date | null;
  arrivalStatus: string | null;
  departureStatus: string | null;
  overtimeStatus: AttendanceOvertimeStatus | null;
  overtimeCalculatedMinutes: number | null;
  overtimeApprovedMinutes: number | null;
  systemClosedAt: Date | null;
}) {
  return {
    attendanceId: attendance.id,
    checkIn: attendance.checkIn?.toISOString() ?? null,
    checkOut: attendance.checkOut?.toISOString() ?? null,
    administrativeCheckOutAt: attendance.administrativeCheckOutAt?.toISOString() ?? null,
    arrivalStatus: attendance.arrivalStatus,
    departureStatus: attendance.departureStatus,
    overtimeStatus: attendance.overtimeStatus,
    overtimeCalculatedMinutes: attendance.overtimeCalculatedMinutes,
    overtimeApprovedMinutes: attendance.overtimeApprovedMinutes,
    systemClosedAt: attendance.systemClosedAt?.toISOString() ?? null,
  };
}

async function createAttendanceAuditLog(tx: Prisma.TransactionClient, input: {
  attendanceId: string;
  actorUserId?: string | null;
  actorRole?: UserRole | null;
  source: AttendanceAuditSource;
  action: string;
  reason?: string | null;
  beforePayload?: Prisma.InputJsonValue | null;
  afterPayload?: Prisma.InputJsonValue | null;
}) {
  await tx.attendanceAuditLog.create({
    data: {
      attendanceId: input.attendanceId,
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole ?? null,
      source: input.source,
      action: input.action,
      reason: input.reason ?? null,
      beforePayload: input.beforePayload ?? undefined,
      afterPayload: input.afterPayload ?? undefined,
    },
  });
}

export function getLegacyAttendanceStatusForV2(input: {
  legacyStatus: AttendanceStatus;
  arrivalStatus?: string | null;
}) {
  if (input.legacyStatus === AttendanceStatus.OFF) {
    return AttendanceStatus.OFF;
  }

  if (input.arrivalStatus === "TERLAMBAT" || input.arrivalStatus === "WAKTU_CHECKIN_TIDAK_NORMAL") {
    return AttendanceStatus.LATE;
  }

  return AttendanceStatus.ONTIME;
}

export function buildAttendanceV2CheckInData(input: {
  date: Date;
  checkIn: Date;
}) {
  const snapshot = buildAttendanceV2Snapshot({
    date: input.date,
    checkIn: input.checkIn,
    checkOut: null,
  });

  return {
    arrivalStatus: snapshot.arrivalStatus,
    departureStatus: snapshot.departureStatus,
    overtimeRuleVersion: snapshot.overtimeRuleVersion,
    overtimeMorningCalculatedMinutes: snapshot.overtimeMorningCalculatedMinutes,
    overtimeEveningCalculatedMinutes: snapshot.overtimeEveningCalculatedMinutes,
    overtimeCalculatedMinutes: snapshot.overtimeCalculatedMinutes,
    overtimeApprovedMinutes: null,
    overtimeStatus: snapshot.overtimeStatus,
    systemClosedAt: null,
    administrativeCheckOutAt: null,
    overtimeReviewedAt: null,
    overtimeReviewerNote: null,
  };
}

export function buildAttendanceV2CheckOutData(input: {
  date: Date;
  checkIn: Date | null;
  checkOut: Date;
}) {
  const snapshot = buildAttendanceV2Snapshot({
    date: input.date,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
  });

  return {
    arrivalStatus: snapshot.arrivalStatus,
    departureStatus: snapshot.departureStatus,
    overtimeRuleVersion: snapshot.overtimeRuleVersion,
    overtimeMorningCalculatedMinutes: snapshot.overtimeMorningCalculatedMinutes,
    overtimeEveningCalculatedMinutes: snapshot.overtimeEveningCalculatedMinutes,
    overtimeCalculatedMinutes: snapshot.overtimeCalculatedMinutes,
    overtimeStatus: snapshot.overtimeStatus,
    systemClosedAt: null,
  };
}

export async function submitAttendanceCorrectionRequest(input: {
  attendanceId: string;
  employeeId: string;
  requestedCheckoutAt: Date;
  reason: string;
  workDescription: string | null;
  additionalNote: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const attendance = await tx.attendance.findUnique({
      where: {
        id: input.attendanceId,
      },
      select: {
        id: true,
        userId: true,
        date: true,
        checkIn: true,
        checkOut: true,
        arrivalStatus: true,
        departureStatus: true,
        overtimeStatus: true,
        overtimeCalculatedMinutes: true,
        overtimeApprovedMinutes: true,
        administrativeCheckOutAt: true,
        systemClosedAt: true,
      },
    });

    if (!attendance || attendance.userId !== input.employeeId) {
      throw new Error("ABSENSI_TIDAK_DITEMUKAN");
    }

    if (!attendance.checkIn) {
      throw new Error("CHECKIN_BELUM_ADA");
    }

    if (attendance.checkOut) {
      throw new Error("CHECKOUT_SUDAH_ADA");
    }

    if (getAttendanceRuleVersionForDate(attendance.date) !== AttendanceRuleVersion.V2) {
      throw new Error("RULE_V2_BELUM_AKTIF");
    }

    if (!canRequestMissingCheckoutCorrection(attendance.date)) {
      throw new Error("BATAS_KOREKSI_SUDAH_LEWAT");
    }

    const requestedDateKey = formatDateInput(input.requestedCheckoutAt);
    const attendanceDateKey = formatDateInput(attendance.date);

    if (requestedDateKey !== attendanceDateKey) {
      throw new Error("JAM_CHECKOUT_TIDAK_MASUK_AKAL");
    }

    if (input.requestedCheckoutAt.getTime() <= attendance.checkIn.getTime()) {
      throw new Error("JAM_CHECKOUT_HARUS_SETELAH_CHECKIN");
    }

    const existingOpenRequest = await tx.attendanceCorrectionRequest.findFirst({
      where: {
        attendanceId: attendance.id,
        status: AttendanceRequestStatus.PENDING_REVIEW,
      },
      select: {
        id: true,
      },
    });

    if (existingOpenRequest) {
      throw new Error("SUDAH_ADA_KOREKSI_AKTIF");
    }

    const calculatedMinutes = calculateEveningOvertimeMinutes(input.requestedCheckoutAt);

    const request = await tx.attendanceCorrectionRequest.create({
      data: {
        attendanceId: attendance.id,
        employeeId: input.employeeId,
        requestedCheckoutAt: input.requestedCheckoutAt,
        requestedMinutes: calculatedMinutes,
        calculatedMinutes,
        reason: input.reason,
        workDescription: input.workDescription,
        additionalNote: input.additionalNote,
        status: AttendanceRequestStatus.PENDING_REVIEW,
      },
    });

    await tx.attendance.update({
      where: {
        id: attendance.id,
      },
      data: {
        overtimeStatus: AttendanceOvertimeStatus.CORRECTION_REQUESTED,
      },
    });

    await createAttendanceAuditLog(tx, {
      attendanceId: attendance.id,
      actorUserId: input.employeeId,
      actorRole: UserRole.KARYAWAN,
      source: AttendanceAuditSource.EMPLOYEE,
      action: "ATTENDANCE_CORRECTION_REQUESTED",
      reason: input.reason,
      beforePayload: buildAuditPayload(attendance),
      afterPayload: {
        requestId: request.id,
        requestedCheckoutAt: request.requestedCheckoutAt.toISOString(),
        requestedMinutes: request.requestedMinutes,
        status: request.status,
      },
    });

    return request;
  });
}

export async function reviewAttendanceCorrectionRequest(input: {
  requestId: string;
  reviewerUserId: string;
  reviewerRole: UserRole;
  decision: "approve" | "partial" | "reject";
  approvedCheckoutAt?: Date | null;
  approvedMinutes?: number | null;
  overtimeWorkBrand?: BillingBrand | null;
  reviewerNote?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const request = await tx.attendanceCorrectionRequest.findUnique({
      where: {
        id: input.requestId,
      },
      include: {
        attendance: true,
      },
    });

    if (!request) {
      throw new Error("KOREKSI_TIDAK_DITEMUKAN");
    }

    if (request.status !== AttendanceRequestStatus.PENDING_REVIEW) {
      throw new Error("KOREKSI_SUDAH_DIPROSES");
    }

    if (request.employeeId === input.reviewerUserId) {
      throw new Error("TIDAK_BISA_MENYETUJUI_DIRI_SENDIRI");
    }

    const beforePayload = buildAuditPayload(request.attendance);
    let approvedCheckoutAt = input.approvedCheckoutAt ?? request.approvedCheckoutAt ?? null;
    let approvedMinutes = input.approvedMinutes ?? null;
    let requestStatus: AttendanceRequestStatus;
    let attendanceStatus: AttendanceOvertimeStatus;

    if (input.decision === "reject") {
      approvedCheckoutAt = null;
      approvedMinutes = 0;
      requestStatus = AttendanceRequestStatus.REJECTED;
      attendanceStatus = AttendanceOvertimeStatus.REJECTED;
    } else {
      if (approvedCheckoutAt) {
        if (
          formatDateInput(approvedCheckoutAt) !== formatDateInput(request.attendance.date) ||
          (request.attendance.checkIn &&
            approvedCheckoutAt.getTime() <= request.attendance.checkIn.getTime())
        ) {
          throw new Error("JAM_CHECKOUT_PERSETUJUAN_TIDAK_VALID");
        }
      }

      const rawApprovedMinutes =
        approvedMinutes ??
        (approvedCheckoutAt
          ? calculateEveningOvertimeMinutes(approvedCheckoutAt)
          : request.requestedMinutes ?? 0);
      const normalizedApprovedMinutes = Math.max(0, rawApprovedMinutes);
      approvedMinutes = calculateRoundedOvertimeMinutes(normalizedApprovedMinutes);
      requestStatus =
        input.decision === "partial"
          ? AttendanceRequestStatus.PARTIALLY_APPROVED
          : AttendanceRequestStatus.APPROVED;
      attendanceStatus =
        input.decision === "partial"
          ? AttendanceOvertimeStatus.PARTIALLY_APPROVED
          : AttendanceOvertimeStatus.APPROVED;
    }

    const updatedRequest = await tx.attendanceCorrectionRequest.update({
      where: {
        id: request.id,
      },
      data: {
        approvedCheckoutAt,
        approvedMinutes,
        status: requestStatus,
        reviewedByUserId: input.reviewerUserId,
        reviewedAt: new Date(),
        reviewerNote: input.reviewerNote ?? null,
      },
    });

    const approvedDepartureStatus = approvedCheckoutAt
      ? classifyDepartureStatus(approvedCheckoutAt)
      : request.attendance.departureStatus;

    const updatedAttendance = await tx.attendance.update({
      where: {
        id: request.attendanceId,
      },
      data: {
        administrativeCheckOutAt: approvedCheckoutAt,
        departureStatus: approvedDepartureStatus,
        overtimeApprovedMinutes: approvedMinutes,
        overtimeStatus: attendanceStatus,
        overtimeReviewedAt: updatedRequest.reviewedAt,
        overtimeReviewedBy: {
          connect: {
            id: input.reviewerUserId,
          },
        },
        overtimeReviewerNote: input.reviewerNote ?? null,
      },
    });

    await createAttendanceAuditLog(tx, {
      attendanceId: request.attendanceId,
      actorUserId: input.reviewerUserId,
      actorRole: input.reviewerRole,
      source: input.reviewerRole === UserRole.OWNER ? AttendanceAuditSource.OWNER : AttendanceAuditSource.ADMIN,
      action: "ATTENDANCE_CORRECTION_REVIEWED",
      reason: input.reviewerNote ?? null,
      beforePayload,
      afterPayload: {
        requestId: updatedRequest.id,
        requestStatus: updatedRequest.status,
        approvedCheckoutAt: updatedRequest.approvedCheckoutAt?.toISOString() ?? null,
        approvedMinutes: updatedRequest.approvedMinutes,
        attendance: buildAuditPayload(updatedAttendance),
      },
    });

    return {
      request: updatedRequest,
      attendance: updatedAttendance,
    };
  });
}

export async function reviewAttendanceOvertimeDirect(input: {
  attendanceId: string;
  reviewerUserId: string;
  reviewerRole: UserRole;
  decision: "approve" | "partial" | "reject";
  approvedCheckoutAt?: Date | null;
  approvedMinutes?: number | null;
  overtimeWorkBrand?: BillingBrand | null;
  reviewerNote?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const attendance = await tx.attendance.findUnique({
      where: {
        id: input.attendanceId,
      },
    });

    if (!attendance) {
      throw new Error("ABSENSI_TIDAK_DITEMUKAN");
    }

    if (attendance.overtimeRuleVersion !== AttendanceRuleVersion.V2) {
      throw new Error("RULE_V2_BELUM_AKTIF");
    }

    const beforePayload = buildAuditPayload(attendance);
    let approvedCheckoutAt = input.approvedCheckoutAt ?? attendance.administrativeCheckOutAt ?? null;
    let approvedMinutes = input.approvedMinutes ?? null;
    let overtimeStatus: AttendanceOvertimeStatus;

    if (approvedCheckoutAt) {
      if (
        formatDateInput(approvedCheckoutAt) !== formatDateInput(attendance.date) ||
        (attendance.checkIn && approvedCheckoutAt.getTime() <= attendance.checkIn.getTime())
      ) {
        throw new Error("JAM_CHECKOUT_PERSETUJUAN_TIDAK_VALID");
      }
    }

    if (input.decision === "reject") {
      approvedCheckoutAt = null;
      approvedMinutes = 0;
      overtimeStatus = AttendanceOvertimeStatus.REJECTED;
    } else {
      const calculatedMinutesFromCheckout = approvedCheckoutAt
        ? (attendance.overtimeMorningCalculatedMinutes ?? 0) +
          calculateEveningOvertimeMinutes(approvedCheckoutAt)
        : attendance.overtimeCalculatedMinutes ?? 0;
      const rawApprovedMinutes = approvedMinutes ?? calculatedMinutesFromCheckout;
      approvedMinutes = calculateRoundedOvertimeMinutes(Math.max(0, rawApprovedMinutes));
      overtimeStatus =
        input.decision === "partial"
          ? AttendanceOvertimeStatus.PARTIALLY_APPROVED
          : AttendanceOvertimeStatus.APPROVED;
    }

    const updatedAttendance = await tx.attendance.update({
      where: {
        id: attendance.id,
      },
      data: {
        administrativeCheckOutAt: approvedCheckoutAt,
        departureStatus: approvedCheckoutAt
          ? classifyDepartureStatus(approvedCheckoutAt)
          : attendance.departureStatus,
        overtimeApprovedMinutes: approvedMinutes,
        overtimeStatus,
        overtimeReviewedAt: new Date(),
        overtimeReviewedBy: {
          connect: {
            id: input.reviewerUserId,
          },
        },
        overtimeWorkBrand: input.overtimeWorkBrand ?? attendance.overtimeWorkBrand,
        overtimeReviewerNote: input.reviewerNote ?? null,
      },
    });

    await createAttendanceAuditLog(tx, {
      attendanceId: attendance.id,
      actorUserId: input.reviewerUserId,
      actorRole: input.reviewerRole,
      source: input.reviewerRole === UserRole.OWNER ? AttendanceAuditSource.OWNER : AttendanceAuditSource.ADMIN,
      action: "ATTENDANCE_OVERTIME_REVIEWED",
      reason: input.reviewerNote ?? null,
      beforePayload,
      afterPayload: buildAuditPayload(updatedAttendance),
    });

    return updatedAttendance;
  });
}

export async function processMissingCheckoutAttendances(now = new Date()) {
  const todayStart = startOfDay(now);
  const missingCandidates = await prisma.attendance.findMany({
    where: {
      checkIn: {
        not: null,
      },
      checkOut: null,
      status: {
        not: AttendanceStatus.OFF,
      },
      overtimeRuleVersion: AttendanceRuleVersion.V2,
      date: {
        lt: todayStart,
      },
    },
    select: {
      id: true,
      userId: true,
      date: true,
      checkIn: true,
      checkOut: true,
      arrivalStatus: true,
      departureStatus: true,
      overtimeStatus: true,
      overtimeCalculatedMinutes: true,
      overtimeApprovedMinutes: true,
      administrativeCheckOutAt: true,
      systemClosedAt: true,
    },
  });

  let missingCheckoutMarked = 0;
  let autoClosed = 0;

  for (const attendance of missingCandidates) {
    const hasPendingRequest = await prisma.attendanceCorrectionRequest.findFirst({
      where: {
        attendanceId: attendance.id,
        status: AttendanceRequestStatus.PENDING_REVIEW,
      },
      select: {
        id: true,
      },
    });

    if (!attendance.systemClosedAt) {
      const snapshot = buildAttendanceV2Snapshot({
        date: attendance.date,
        checkIn: attendance.checkIn,
        checkOut: null,
        treatMissingCheckoutAsClosed: true,
      });

      const updated = await prisma.attendance.updateMany({
        where: {
          id: attendance.id,
          checkOut: null,
          systemClosedAt: null,
        },
        data: {
          departureStatus: snapshot.departureStatus,
          overtimeStatus: AttendanceOvertimeStatus.MISSING_CHECKOUT,
          overtimeMorningCalculatedMinutes: snapshot.overtimeMorningCalculatedMinutes,
          overtimeEveningCalculatedMinutes: null,
          overtimeCalculatedMinutes: snapshot.overtimeMorningCalculatedMinutes,
          systemClosedAt: now,
        },
      });

      if (updated.count > 0) {
        missingCheckoutMarked += 1;
        await prisma.attendanceAuditLog.create({
          data: {
            attendanceId: attendance.id,
            source: AttendanceAuditSource.SYSTEM,
            action: "ATTENDANCE_MARKED_MISSING_CHECKOUT",
            beforePayload: buildAuditPayload(attendance),
            afterPayload: {
              departureStatus: snapshot.departureStatus,
              overtimeStatus: AttendanceOvertimeStatus.MISSING_CHECKOUT,
              systemClosedAt: now.toISOString(),
            },
          },
        });
      }
    }

    if (hasPendingRequest || canRequestMissingCheckoutCorrection(attendance.date, now)) {
      continue;
    }

    const updated = await prisma.attendance.updateMany({
      where: {
        id: attendance.id,
        checkOut: null,
        overtimeStatus: {
          in: [AttendanceOvertimeStatus.MISSING_CHECKOUT, AttendanceOvertimeStatus.CORRECTION_REQUESTED],
        },
      },
      data: {
        overtimeStatus: AttendanceOvertimeStatus.AUTO_CLOSED,
        overtimeApprovedMinutes: 0,
        overtimeReviewedAt: now,
        overtimeReviewerNote: "Ditutup otomatis karena tidak ada koreksi check-out sampai batas waktu.",
      },
    });

    if (updated.count > 0) {
      autoClosed += 1;
      await prisma.attendanceAuditLog.create({
        data: {
          attendanceId: attendance.id,
          source: AttendanceAuditSource.SYSTEM,
          action: "ATTENDANCE_AUTO_CLOSED",
          reason: "Tidak ada koreksi check-out sampai batas waktu.",
          beforePayload: buildAuditPayload(attendance),
          afterPayload: {
            overtimeStatus: AttendanceOvertimeStatus.AUTO_CLOSED,
            overtimeApprovedMinutes: 0,
            closedAt: now.toISOString(),
          },
        },
      });
    }
  }

  return {
    missingCheckoutMarked,
    autoClosed,
  };
}

export async function getAttendanceReviewSummary(input: {
  year: number;
  month: number;
  userId?: string;
  startDate?: Date;
  endDate?: Date;
}): Promise<AttendanceReviewSummary> {
  const { start, endExclusive } =
    input.startDate && input.endDate
      ? getInclusiveDateRange({ startDate: input.startDate, endDate: input.endDate })
      : (() => {
          const bounds = getMonthBounds(input.year, input.month);
          return { start: bounds.start, endExclusive: bounds.end };
        })();
  const where = {
    date: {
      gte: start,
      lt: endExclusive,
    },
    overtimeRuleVersion: AttendanceRuleVersion.V2,
    ...(input.userId ? { userId: input.userId } : {}),
  } satisfies Prisma.AttendanceWhereInput;

  const [missingCheckoutCount, pendingReviewCount, approvedRows, rejectedCount, correctionRequestCount] =
    await Promise.all([
      prisma.attendance.count({
        where: {
          ...where,
          overtimeStatus: AttendanceOvertimeStatus.MISSING_CHECKOUT,
        },
      }),
      prisma.attendance.count({
        where: {
          ...where,
          overtimeStatus: {
            in: [
              AttendanceOvertimeStatus.CALCULATED,
              AttendanceOvertimeStatus.CORRECTION_REQUESTED,
              AttendanceOvertimeStatus.PENDING_REVIEW,
            ],
          },
        },
      }),
      prisma.attendance.findMany({
        where: {
          ...where,
          overtimeStatus: {
            in: [
              AttendanceOvertimeStatus.APPROVED,
              AttendanceOvertimeStatus.PARTIALLY_APPROVED,
            ],
          },
        },
        select: {
          overtimeApprovedMinutes: true,
        },
      }),
      prisma.attendance.count({
        where: {
          ...where,
          overtimeStatus: AttendanceOvertimeStatus.REJECTED,
        },
      }),
      prisma.attendanceCorrectionRequest.count({
        where: {
          attendance: where,
          status: AttendanceRequestStatus.PENDING_REVIEW,
        },
      }),
    ]);

  return {
    missingCheckoutCount,
    correctionRequestCount,
    pendingReviewCount,
    approvedCount: approvedRows.length,
    rejectedCount,
    approvedMinutesTotal: approvedRows.reduce(
      (sum, row) => sum + (row.overtimeApprovedMinutes ?? 0),
      0,
    ),
  };
}

export async function getAttendanceVerificationRows(input: {
  year: number;
  month: number;
  userId?: string;
  limit?: number;
  startDate?: Date;
  endDate?: Date;
}) {
  const { start, endExclusive } =
    input.startDate && input.endDate
      ? getInclusiveDateRange({ startDate: input.startDate, endDate: input.endDate })
      : (() => {
          const bounds = getMonthBounds(input.year, input.month);
          return { start: bounds.start, endExclusive: bounds.end };
        })();
  const rows = await prisma.attendance.findMany({
    where: {
      date: {
        gte: start,
        lt: endExclusive,
      },
      overtimeRuleVersion: AttendanceRuleVersion.V2,
      ...(input.userId ? { userId: input.userId } : {}),
      OR: [
        {
          overtimeStatus: {
            in: [
              AttendanceOvertimeStatus.CALCULATED,
              AttendanceOvertimeStatus.CORRECTION_REQUESTED,
              AttendanceOvertimeStatus.MISSING_CHECKOUT,
              AttendanceOvertimeStatus.PENDING_REVIEW,
              AttendanceOvertimeStatus.APPROVED,
              AttendanceOvertimeStatus.PARTIALLY_APPROVED,
              AttendanceOvertimeStatus.REJECTED,
              AttendanceOvertimeStatus.AUTO_CLOSED,
              AttendanceOvertimeStatus.CANCELED,
            ],
          },
        },
        {
          overtimeCalculatedMinutes: {
            gt: 0,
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
      administrativeCheckOutAt: true,
      arrivalStatus: true,
      departureStatus: true,
      overtimeStatus: true,
      overtimeMorningCalculatedMinutes: true,
      overtimeEveningCalculatedMinutes: true,
      overtimeCalculatedMinutes: true,
      overtimeApprovedMinutes: true,
      overtimeWorkBrand: true,
      overtimeWorkDescription: true,
      overtimeCanceledAt: true,
      overtimeCancellationReason: true,
      overtimeCancellationNote: true,
      user: {
        select: {
          name: true,
          email: true,
        },
      },
      correctionRequests: {
        orderBy: {
          createdAt: "desc",
        },
        take: 1,
        select: {
          id: true,
          requestedCheckoutAt: true,
          approvedCheckoutAt: true,
          requestedMinutes: true,
          approvedMinutes: true,
          calculatedMinutes: true,
          reason: true,
          workDescription: true,
          additionalNote: true,
          status: true,
          reviewerNote: true,
          reviewedAt: true,
          employee: {
            select: {
              name: true,
            },
          },
        },
      },
    },
    orderBy: [{ date: "desc" }, { user: { name: "asc" } }],
    take: input.limit,
  });

  return rows.map<AttendanceVerificationRow>((row) => ({
    attendanceId: row.id,
    userId: row.userId,
    name: row.user.name,
    email: row.user.email,
    date: row.date,
    checkIn: row.checkIn,
    checkOut: row.checkOut,
    administrativeCheckOutAt: row.administrativeCheckOutAt,
    arrivalStatus: normalizeJsonEnumValue(row.arrivalStatus),
    departureStatus: normalizeJsonEnumValue(row.departureStatus),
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
    latestRequest: row.correctionRequests[0]
      ? {
          ...row.correctionRequests[0],
          employeeName: row.correctionRequests[0].employee.name,
        }
      : null,
  }));
}

export async function getEmployeeAttendanceCorrectionRequests(userId: string, limit = 8) {
  return prisma.attendanceCorrectionRequest.findMany({
    where: {
      employeeId: userId,
    },
    orderBy: {
      createdAt: "desc",
    },
    take: limit,
    select: {
      id: true,
      attendanceId: true,
      requestedCheckoutAt: true,
      approvedCheckoutAt: true,
      requestedMinutes: true,
      approvedMinutes: true,
      calculatedMinutes: true,
      reason: true,
      workDescription: true,
      additionalNote: true,
      status: true,
      reviewerNote: true,
      reviewedAt: true,
      createdAt: true,
      attendance: {
        select: {
          date: true,
          checkIn: true,
          checkOut: true,
        },
      },
    },
  });
}

export async function buildMonthlyOvertimeShadowRows(input: {
  year: number;
  month: number;
  userId?: string;
  startDate?: Date;
  endDate?: Date;
}) {
  const { start, endExclusive } =
    input.startDate && input.endDate
      ? getInclusiveDateRange({ startDate: input.startDate, endDate: input.endDate })
      : (() => {
          const bounds = getMonthBounds(input.year, input.month);
          return { start: bounds.start, endExclusive: bounds.end };
        })();
  const rows = await prisma.attendance.findMany({
    where: {
      date: {
        gte: start,
        lt: endExclusive,
      },
      overtimeRuleVersion: AttendanceRuleVersion.V2,
      ...(input.userId ? { userId: input.userId } : {}),
    },
    select: {
      id: true,
      userId: true,
      date: true,
      checkOut: true,
      overtimeCalculatedMinutes: true,
      overtimeApprovedMinutes: true,
      overtimeStatus: true,
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
    orderBy: [{ date: "desc" }, { user: { name: "asc" } }],
  });

  return rows.map((row) => {
    const legacyMinutes = row.checkOut
      ? Math.round(
          Math.max(
            0,
            Math.round(
              ((row.checkOut.getTime() - getAppTimeOnDate(row.date, 16, 0, 0).getTime()) /
                60000) * 100,
            ) / 100,
          ) * 60,
        )
      : 0;

    return {
      attendanceId: row.id,
      userId: row.userId,
      name: row.user.name,
      email: row.user.email,
      date: row.date,
      legacyMinutes,
      calculatedMinutes: row.overtimeCalculatedMinutes ?? 0,
      approvedMinutes: row.overtimeApprovedMinutes ?? 0,
      overtimeStatus: row.overtimeStatus,
      deltaMinutes: (row.overtimeApprovedMinutes ?? row.overtimeCalculatedMinutes ?? 0) - legacyMinutes,
    };
  });
}

export function buildRequestedCheckoutAt(attendanceDate: Date, timeValue: string) {
  const matched = timeValue.trim().match(/^(\d{1,2}):(\d{2})$/);

  if (!matched) {
    return null;
  }

  const hour = Number(matched[1]);
  const minute = Number(matched[2]);

  if (
    Number.isNaN(hour) ||
    Number.isNaN(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  const { year, month, day } = getAppDateParts(attendanceDate);
  return new Date(Date.UTC(year, month - 1, day, hour - 7, minute, 0, 0));
}

export function getAttendanceReminderMoments(date: Date) {
  return [
    getAppTimeOnDate(date, 16, 0, 0),
    getAppTimeOnDate(date, 17, 15, 0),
    getAppTimeOnDate(date, 21, 0, 0),
    getAppTimeOnDate(date, 23, 30, 0),
  ];
}

export function shouldAutoMarkMissingCheckout(attendanceDate: Date, now = new Date()) {
  return startOfDay(now).getTime() > startOfDay(attendanceDate).getTime();
}

export function getAdministrativeCloseDate(attendanceDate: Date) {
  return addDays(startOfDay(attendanceDate), 1);
}
