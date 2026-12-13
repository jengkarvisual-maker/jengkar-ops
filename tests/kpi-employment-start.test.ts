import assert from "node:assert/strict";
import test from "node:test";

import { isUserActiveForKpiMonth } from "../lib/kpi";

test("employee starting in August is excluded from June and July KPI", () => {
  const user = { employmentStartDate: new Date("2026-08-01T00:00:00.000Z") };

  assert.equal(isUserActiveForKpiMonth(user, 2026, 6), false);
  assert.equal(isUserActiveForKpiMonth(user, 2026, 7), false);
});

test("employee starting in August is included from August KPI", () => {
  const user = { employmentStartDate: new Date("2026-08-01T00:00:00.000Z") };

  assert.equal(isUserActiveForKpiMonth(user, 2026, 8), true);
});

test("legacy employee without start date keeps old KPI behavior", () => {
  assert.equal(isUserActiveForKpiMonth({ employmentStartDate: null }, 2026, 6), true);
});
