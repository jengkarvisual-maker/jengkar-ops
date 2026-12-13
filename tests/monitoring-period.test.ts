import assert from "node:assert/strict";
import test from "node:test";

import {
  getInclusiveDateRange,
  getMonitoringPresetBounds,
  resolveMonitoringPeriod,
} from "../lib/monitoring-period";
import { formatDateInput, parseDateInput } from "../lib/utils";

test("monitoring period this-week uses Monday to Sunday", () => {
  const anchor = parseDateInput("2026-08-13");

  assert.ok(anchor);

  const bounds = getMonitoringPresetBounds("this-week", anchor);

  assert.equal(formatDateInput(bounds.startDate), "2026-08-10");
  assert.equal(formatDateInput(bounds.endDate), "2026-08-16");
});

test("monitoring period last-week uses the previous Monday to Sunday", () => {
  const anchor = parseDateInput("2026-08-13");

  assert.ok(anchor);

  const bounds = getMonitoringPresetBounds("last-week", anchor);

  assert.equal(formatDateInput(bounds.startDate), "2026-08-03");
  assert.equal(formatDateInput(bounds.endDate), "2026-08-09");
});

test("monitoring period this-month starts at the first date and ends today", () => {
  const anchor = parseDateInput("2026-08-13");

  assert.ok(anchor);

  const bounds = getMonitoringPresetBounds("this-month", anchor);

  assert.equal(formatDateInput(bounds.startDate), "2026-08-01");
  assert.equal(formatDateInput(bounds.endDate), "2026-08-13");
});

test("custom monitoring period rejects an end date before the start date", () => {
  const period = resolveMonitoringPeriod({
    preset: "custom",
    startDate: "2026-08-17",
    endDate: "2026-08-11",
  });

  assert.equal(period.isValid, false);
  assert.match(period.errorMessage ?? "", /Tanggal akhir/);
});

test("inclusive monitoring range returns next day as exclusive query bound", () => {
  const startDate = parseDateInput("2026-08-11");
  const endDate = parseDateInput("2026-08-17");

  assert.ok(startDate);
  assert.ok(endDate);

  const range = getInclusiveDateRange({ startDate, endDate });

  assert.equal(formatDateInput(range.start), "2026-08-11");
  assert.equal(formatDateInput(range.endExclusive), "2026-08-18");
});
