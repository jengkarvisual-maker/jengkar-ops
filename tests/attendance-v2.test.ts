import test from "node:test";
import assert from "node:assert/strict";
import {
  AttendanceArrivalStatus,
  AttendanceDepartureStatus,
  AttendanceOvertimeStatus,
} from "@prisma/client";

import {
  buildAttendanceV2Snapshot,
  calculateEveningOvertimeMinutes,
  calculateMorningOvertimeMinutes,
  calculateRoundedOvertimeMinutes,
  canRequestMissingCheckoutCorrection,
  classifyArrivalStatus,
  classifyDepartureStatus,
  getCorrectionDeadlineForAttendance,
} from "../lib/attendance-v2";
import {
  getAdministrativeCloseDate,
  getAttendanceReminderMoments,
  shouldAutoMarkMissingCheckout,
} from "../lib/attendance-review";
import { formatDateInput } from "../lib/utils";

function jakartaDate(value: string) {
  return new Date(`${value}+07:00`);
}

test("classifyArrivalStatus follows all edge ranges", () => {
  assert.equal(
    classifyArrivalStatus(jakartaDate("2026-08-04T02:59:59")),
    AttendanceArrivalStatus.WAKTU_CHECKIN_TIDAK_NORMAL,
  );
  assert.equal(
    classifyArrivalStatus(jakartaDate("2026-08-04T03:00:00")),
    AttendanceArrivalStatus.DATANG_LEBIH_AWAL,
  );
  assert.equal(
    classifyArrivalStatus(jakartaDate("2026-08-04T08:29:59")),
    AttendanceArrivalStatus.DATANG_LEBIH_AWAL,
  );
  assert.equal(
    classifyArrivalStatus(jakartaDate("2026-08-04T08:30:00")),
    AttendanceArrivalStatus.TEPAT_WAKTU,
  );
  assert.equal(
    classifyArrivalStatus(jakartaDate("2026-08-04T09:00:59")),
    AttendanceArrivalStatus.TEPAT_WAKTU,
  );
  assert.equal(
    classifyArrivalStatus(jakartaDate("2026-08-04T09:01:00")),
    AttendanceArrivalStatus.TERLAMBAT,
  );
  assert.equal(
    classifyArrivalStatus(jakartaDate("2026-08-04T15:59:59")),
    AttendanceArrivalStatus.TERLAMBAT,
  );
  assert.equal(
    classifyArrivalStatus(jakartaDate("2026-08-04T16:00:00")),
    AttendanceArrivalStatus.WAKTU_CHECKIN_TIDAK_NORMAL,
  );
});

test("classifyDepartureStatus follows all edge ranges", () => {
  assert.equal(
    classifyDepartureStatus(jakartaDate("2026-08-04T15:59:59")),
    AttendanceDepartureStatus.PULANG_LEBIH_AWAL,
  );
  assert.equal(
    classifyDepartureStatus(jakartaDate("2026-08-04T16:00:00")),
    AttendanceDepartureStatus.TEPAT_WAKTU,
  );
  assert.equal(
    classifyDepartureStatus(jakartaDate("2026-08-04T17:00:59")),
    AttendanceDepartureStatus.TEPAT_WAKTU,
  );
  assert.equal(
    classifyDepartureStatus(jakartaDate("2026-08-04T17:01:00")),
    AttendanceDepartureStatus.KANDIDAT_LEMBUR_SORE,
  );
  assert.equal(
    classifyDepartureStatus(jakartaDate("2026-08-04T23:59:00")),
    AttendanceDepartureStatus.KANDIDAT_LEMBUR_SORE,
  );
});

test("overtime calculations keep actual minute precision before rounding", () => {
  assert.equal(calculateMorningOvertimeMinutes(jakartaDate("2026-08-04T07:30:00")), 60);
  assert.equal(calculateMorningOvertimeMinutes(jakartaDate("2026-08-04T08:00:00")), 30);
  assert.equal(calculateMorningOvertimeMinutes(jakartaDate("2026-08-04T08:29:00")), 1);
  assert.equal(calculateMorningOvertimeMinutes(jakartaDate("2026-08-04T08:30:00")), 0);

  assert.equal(calculateEveningOvertimeMinutes(jakartaDate("2026-08-04T17:01:00")), 1);
  assert.equal(calculateEveningOvertimeMinutes(jakartaDate("2026-08-04T17:30:00")), 30);
  assert.equal(calculateEveningOvertimeMinutes(jakartaDate("2026-08-04T18:30:00")), 90);

  assert.equal(calculateRoundedOvertimeMinutes(8, 15), 0);
  assert.equal(calculateRoundedOvertimeMinutes(22, 15), 15);
  assert.equal(calculateRoundedOvertimeMinutes(44, 15), 30);
  assert.equal(calculateRoundedOvertimeMinutes(74, 15), 60);
});

test("missing checkout snapshot never fabricates midnight overtime", () => {
  const snapshot = buildAttendanceV2Snapshot({
    date: jakartaDate("2026-08-04T00:00:00"),
    checkIn: jakartaDate("2026-08-04T07:30:00"),
    checkOut: null,
    treatMissingCheckoutAsClosed: true,
  });

  assert.equal(snapshot.departureStatus, AttendanceDepartureStatus.BELUM_CHECKOUT);
  assert.equal(snapshot.overtimeMorningCalculatedMinutes, 60);
  assert.equal(snapshot.overtimeEveningCalculatedMinutes, 0);
  assert.equal(snapshot.overtimeCalculatedMinutes, 60);
  assert.equal(snapshot.overtimeStatus, AttendanceOvertimeStatus.MISSING_CHECKOUT);
});

test("correction deadline and administrative closing follow the next-day policy", () => {
  const attendanceDate = jakartaDate("2026-08-04T00:00:00");
  const correctionDeadline = getCorrectionDeadlineForAttendance(attendanceDate);
  const closeDate = getAdministrativeCloseDate(attendanceDate);
  const oneSecondBeforeDeadline = new Date(correctionDeadline.getTime() - 1000);
  const oneSecondAfterDeadline = new Date(correctionDeadline.getTime() + 1000);

  assert.equal(formatDateInput(closeDate), "2026-08-05");
  assert.equal(correctionDeadline.getTime() > closeDate.getTime(), true);
  assert.equal(correctionDeadline.getUTCDate(), closeDate.getUTCDate());

  assert.equal(canRequestMissingCheckoutCorrection(attendanceDate, oneSecondBeforeDeadline), true);
  assert.equal(canRequestMissingCheckoutCorrection(attendanceDate, oneSecondAfterDeadline), false);
});

test("scheduler helpers are idempotent across date boundaries", () => {
  const attendanceDate = jakartaDate("2026-08-04T00:00:00");

  assert.equal(
    shouldAutoMarkMissingCheckout(attendanceDate, jakartaDate("2026-08-04T23:59:59")),
    false,
  );
  assert.equal(
    shouldAutoMarkMissingCheckout(attendanceDate, jakartaDate("2026-08-05T00:00:01")),
    true,
  );

  const reminders = getAttendanceReminderMoments(attendanceDate).map((value) => value.toISOString());
  assert.deepEqual(reminders, [
    jakartaDate("2026-08-04T16:00:00").toISOString(),
    jakartaDate("2026-08-04T17:15:00").toISOString(),
    jakartaDate("2026-08-04T21:00:00").toISOString(),
    jakartaDate("2026-08-04T23:30:00").toISOString(),
  ]);
});
