import assert from "node:assert/strict";
import test from "node:test";

import {
  isOvertimeBrandRequiredForPayment,
  isPaymentCenterStatusFilter,
  resolvePaymentCenterFilters,
} from "../lib/payment-center";

test("payment center this-week preset uses Monday to Sunday", () => {
  const filters = resolvePaymentCenterFilters({
    preset: "this-week",
    start: "2026-08-10",
    end: "2026-08-16",
  });

  assert.equal(filters.startDate, "2026-08-10");
  assert.equal(filters.endDate, "2026-08-16");
  assert.equal(filters.isValidPeriod, true);
});

test("payment center rejects unknown status filters", () => {
  assert.equal(isPaymentCenterStatusFilter("READY"), true);
  assert.equal(isPaymentCenterStatusFilter("NOT_A_STATUS"), false);
});

test("payment center custom filter preserves selected values", () => {
  const filters = resolvePaymentCenterFilters({
    preset: "custom",
    start: "2026-08-01",
    end: "2026-08-15",
    employee: "user_123",
    brand: "JENGKAR_MEDIA",
    status: "PAID",
    q: "Nanda",
  });

  assert.equal(filters.preset, "custom");
  assert.equal(filters.startDate, "2026-08-01");
  assert.equal(filters.endDate, "2026-08-15");
  assert.equal(filters.employeeId, "user_123");
  assert.equal(filters.brand, "JENGKAR_MEDIA");
  assert.equal(filters.status, "PAID");
  assert.equal(filters.search, "Nanda");
});

test("overtime brand is only required for payment from 18 August 2026", () => {
  assert.equal(isOvertimeBrandRequiredForPayment(new Date("2026-08-17T00:00:00.000Z")), false);
  assert.equal(isOvertimeBrandRequiredForPayment(new Date("2026-08-18T00:00:00.000Z")), true);
});
