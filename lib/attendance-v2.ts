import {
  AttendanceArrivalStatus,
  AttendanceDepartureStatus,
  AttendanceOvertimeStatus,
  AttendanceRuleVersion,
  AttendanceRequestStatus,
} from "@prisma/client";

import { APP_TIME_ZONE, addDays, formatDateInput, getAppDateParts, getAppTimeOnDate, startOfDay } from "@/lib/utils";

const DEFAULT_CORRECTION_DEADLINE = "12:00";
const DEFAULT_ROUNDING_MINUTES = 15;

type CorrectionDeadline = {
  hour: number;
  minute: number;
};

export type AttendanceRuleConfig = {
  timezone: string;
  ruleV2Enabled: boolean;
  payrollV2Enabled: boolean;
  shadowModeEnabled: boolean;
  effectiveDate: Date | null;
  correctionDeadline: CorrectionDeadline;
  correctionDeadlineLabel: string;
  roundingMinutes: number;
};

export type AttendanceV2Snapshot = {
  arrivalStatus: AttendanceArrivalStatus | null;
  departureStatus: AttendanceDepartureStatus | null;
  overtimeRuleVersion: AttendanceRuleVersion;
  overtimeMorningCalculatedMinutes: number;
  overtimeEveningCalculatedMinutes: number;
  overtimeCalculatedMinutes: number;
  overtimeStatus: AttendanceOvertimeStatus;
};

function parseBooleanFlag(value: string | undefined, defaultValue = false) {
  if (!value) {
    return defaultValue;
  }

  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function parseEffectiveDate(value: string | undefined) {
  if (!value) {
    return null;
  }

  const normalized = value.trim();
  const matched = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!matched) {
    return null;
  }

  const date = startOfDay(new Date(`${matched[1]}-${matched[2]}-${matched[3]}T00:00:00+07:00`));
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseCorrectionDeadline(value: string | undefined): CorrectionDeadline {
  const normalized = value?.trim() || DEFAULT_CORRECTION_DEADLINE;
  const matched = normalized.match(/^(\d{1,2}):(\d{2})$/);

  if (!matched) {
    return { hour: 12, minute: 0 };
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
    return { hour: 12, minute: 0 };
  }

  return { hour, minute };
}

function parseRoundingMinutes(value: string | undefined) {
  const parsed = Number(value ?? DEFAULT_ROUNDING_MINUTES);

  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 180) {
    return DEFAULT_ROUNDING_MINUTES;
  }

  return parsed;
}

let cachedConfig: AttendanceRuleConfig | null = null;

export function getAttendanceRuleConfig(): AttendanceRuleConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const correctionDeadline = parseCorrectionDeadline(
    process.env.MISSING_CHECKOUT_CORRECTION_DEADLINE,
  );

  cachedConfig = {
    timezone: process.env.ATTENDANCE_TIMEZONE?.trim() || APP_TIME_ZONE,
    ruleV2Enabled: parseBooleanFlag(process.env.ATTENDANCE_RULE_V2_ENABLED, false),
    payrollV2Enabled: parseBooleanFlag(process.env.ATTENDANCE_RULE_V2_PAYROLL_ENABLED, false),
    shadowModeEnabled: parseBooleanFlag(process.env.ATTENDANCE_RULE_V2_SHADOW_ENABLED, true),
    effectiveDate: parseEffectiveDate(process.env.ATTENDANCE_RULE_V2_EFFECTIVE_DATE),
    correctionDeadline,
    correctionDeadlineLabel: `${`${correctionDeadline.hour}`.padStart(2, "0")}:${`${correctionDeadline.minute}`.padStart(2, "0")}`,
    roundingMinutes: parseRoundingMinutes(process.env.OVERTIME_ROUNDING_MINUTES),
  };

  return cachedConfig;
}

export function isAttendanceRuleV2ActiveForDate(date: Date) {
  const config = getAttendanceRuleConfig();

  if (!config.ruleV2Enabled || !config.effectiveDate) {
    return false;
  }

  return startOfDay(date).getTime() >= config.effectiveDate.getTime();
}

export function isAttendancePayrollV2ActiveForDate(date: Date) {
  const config = getAttendanceRuleConfig();
  return config.payrollV2Enabled && isAttendanceRuleV2ActiveForDate(date);
}

export function shouldRunAttendanceShadowModeForDate(date: Date) {
  const config = getAttendanceRuleConfig();
  return config.shadowModeEnabled && isAttendanceRuleV2ActiveForDate(date);
}

export function getAttendanceRuleVersionForDate(date: Date) {
  return isAttendanceRuleV2ActiveForDate(date)
    ? AttendanceRuleVersion.V2
    : AttendanceRuleVersion.LEGACY;
}

function buildTimeNumber(date: Date) {
  const parts = getAppDateParts(date);
  return parts.hour * 10000 + parts.minute * 100 + parts.second;
}

export function classifyArrivalStatus(checkIn: Date) {
  const timeNumber = buildTimeNumber(checkIn);

  if (timeNumber >= 30000 && timeNumber <= 82959) {
    return AttendanceArrivalStatus.DATANG_LEBIH_AWAL;
  }

  if (timeNumber >= 83000 && timeNumber <= 90059) {
    return AttendanceArrivalStatus.TEPAT_WAKTU;
  }

  if (timeNumber >= 90100 && timeNumber <= 155959) {
    return AttendanceArrivalStatus.TERLAMBAT;
  }

  return AttendanceArrivalStatus.WAKTU_CHECKIN_TIDAK_NORMAL;
}

export function classifyDepartureStatus(checkOut: Date) {
  const timeNumber = buildTimeNumber(checkOut);

  if (timeNumber < 160000) {
    return AttendanceDepartureStatus.PULANG_LEBIH_AWAL;
  }

  if (timeNumber <= 170059) {
    return AttendanceDepartureStatus.TEPAT_WAKTU;
  }

  return AttendanceDepartureStatus.KANDIDAT_LEMBUR_SORE;
}

export function calculateMorningOvertimeMinutes(checkIn: Date) {
  const arrivalStatus = classifyArrivalStatus(checkIn);

  if (arrivalStatus !== AttendanceArrivalStatus.DATANG_LEBIH_AWAL) {
    return 0;
  }

  const morningThreshold = getAppTimeOnDate(checkIn, 8, 30, 0);
  const minutes = Math.floor((morningThreshold.getTime() - checkIn.getTime()) / 60000);
  return Math.max(0, minutes);
}

export function calculateEveningOvertimeMinutes(checkOut: Date | null) {
  if (!checkOut) {
    return 0;
  }

  const departureStatus = classifyDepartureStatus(checkOut);

  if (departureStatus !== AttendanceDepartureStatus.KANDIDAT_LEMBUR_SORE) {
    return 0;
  }

  const eveningThreshold = getAppTimeOnDate(checkOut, 17, 0, 0);
  const minutes = Math.floor((checkOut.getTime() - eveningThreshold.getTime()) / 60000);
  return Math.max(0, minutes);
}

export function calculateRoundedOvertimeMinutes(minutes: number, interval = getAttendanceRuleConfig().roundingMinutes) {
  if (minutes <= 0) {
    return 0;
  }

  if (!Number.isInteger(interval) || interval <= 0) {
    return minutes;
  }

  return Math.floor(minutes / interval) * interval;
}

export function getCorrectionDeadlineForAttendance(attendanceDate: Date) {
  const config = getAttendanceRuleConfig();
  const nextDay = addDays(startOfDay(attendanceDate), 1);

  return getAppTimeOnDate(
    nextDay,
    config.correctionDeadline.hour,
    config.correctionDeadline.minute,
    0,
  );
}

export function canRequestMissingCheckoutCorrection(attendanceDate: Date, now = new Date()) {
  return now.getTime() <= getCorrectionDeadlineForAttendance(attendanceDate).getTime();
}

export function buildAttendanceV2Snapshot(input: {
  date: Date;
  checkIn: Date | null;
  checkOut: Date | null;
  treatMissingCheckoutAsClosed?: boolean;
}): AttendanceV2Snapshot {
  const { date, checkIn, checkOut, treatMissingCheckoutAsClosed = false } = input;
  const arrivalStatus = checkIn ? classifyArrivalStatus(checkIn) : null;
  const departureStatus = checkOut
    ? classifyDepartureStatus(checkOut)
    : treatMissingCheckoutAsClosed
      ? AttendanceDepartureStatus.BELUM_CHECKOUT
      : null;
  const overtimeMorningCalculatedMinutes = checkIn ? calculateMorningOvertimeMinutes(checkIn) : 0;
  const overtimeEveningCalculatedMinutes = calculateEveningOvertimeMinutes(checkOut);
  const overtimeCalculatedMinutes =
    overtimeMorningCalculatedMinutes + overtimeEveningCalculatedMinutes;

  let overtimeStatus: AttendanceOvertimeStatus = AttendanceOvertimeStatus.NONE;

  if (treatMissingCheckoutAsClosed && !checkOut) {
    overtimeStatus = AttendanceOvertimeStatus.MISSING_CHECKOUT;
  } else if (overtimeCalculatedMinutes > 0) {
    overtimeStatus = AttendanceOvertimeStatus.PENDING_REVIEW;
  }

  return {
    arrivalStatus,
    departureStatus,
    overtimeRuleVersion: getAttendanceRuleVersionForDate(date),
    overtimeMorningCalculatedMinutes,
    overtimeEveningCalculatedMinutes,
    overtimeCalculatedMinutes,
    overtimeStatus,
  };
}

export function arrivalStatusLabel(status: AttendanceArrivalStatus | null) {
  if (!status) {
    return "Belum check-in";
  }

  if (status === AttendanceArrivalStatus.DATANG_LEBIH_AWAL) return "Datang lebih awal";
  if (status === AttendanceArrivalStatus.TEPAT_WAKTU) return "Tepat waktu";
  if (status === AttendanceArrivalStatus.TERLAMBAT) return "Terlambat";
  return "Waktu check-in tidak normal";
}

export function departureStatusLabel(status: AttendanceDepartureStatus | null) {
  if (!status) {
    return "Belum check-out";
  }

  if (status === AttendanceDepartureStatus.PULANG_LEBIH_AWAL) return "Pulang lebih awal";
  if (status === AttendanceDepartureStatus.TEPAT_WAKTU) return "Tepat waktu";
  if (status === AttendanceDepartureStatus.KANDIDAT_LEMBUR_SORE) return "Kandidat lembur";
  return "Belum check-out";
}

export function overtimeStatusLabel(status: AttendanceOvertimeStatus | AttendanceRequestStatus | null) {
  if (!status) {
    return "Tidak ada lembur";
  }

  switch (status) {
    case AttendanceOvertimeStatus.NONE:
      return "Tidak ada lembur";
    case AttendanceOvertimeStatus.PENDING_REVIEW:
    case AttendanceRequestStatus.PENDING_REVIEW:
      return "Menunggu persetujuan";
    case AttendanceOvertimeStatus.CALCULATED:
      return "Menunggu persetujuan";
    case AttendanceOvertimeStatus.MISSING_CHECKOUT:
      return "Belum check-out";
    case AttendanceOvertimeStatus.CORRECTION_REQUESTED:
      return "Koreksi diajukan";
    case AttendanceOvertimeStatus.APPROVED:
    case AttendanceRequestStatus.APPROVED:
      return "Lembur disetujui";
    case AttendanceOvertimeStatus.PARTIALLY_APPROVED:
    case AttendanceRequestStatus.PARTIALLY_APPROVED:
      return "Disetujui setelah koreksi";
    case AttendanceOvertimeStatus.REJECTED:
    case AttendanceRequestStatus.REJECTED:
      return "Lembur ditolak";
    case AttendanceOvertimeStatus.CANCELED:
      return "Dibatalkan";
    case AttendanceOvertimeStatus.AUTO_CLOSED:
    case AttendanceRequestStatus.AUTO_CLOSED:
      return "Ditutup otomatis";
    default:
      return "Tidak ada lembur";
  }
}

export function formatAttendanceRuleDate(date: Date) {
  return formatDateInput(startOfDay(date));
}
