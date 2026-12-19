import assert from "node:assert/strict";
import test from "node:test";
import { SalesPortalOpportunityStage } from "@prisma/client";

import { cohortConversionRate, safeCostMetric, validateSalesStageChange } from "../lib/sales-portal-rules";
import { normalizeContact } from "../lib/sales-portal";
import { resolveSalesService } from "../lib/sales-service-catalog";

test("contact normalization recognizes the same phone with cosmetic differences", () => {
  assert.equal(normalizeContact("+62 812-3456-7890"), "+6281234567890");
  assert.equal(normalizeContact("+62(812)34567890"), "+6281234567890");
});

test("sales service catalog accepts brand options and requires a custom Other value", () => {
  assert.equal(resolveSalesService("bliss-by-puy", "Wedding Makeup", ""), "Wedding Makeup");
  assert.equal(resolveSalesService("waju-attire", "OTHER", "Sewa Aksesori Khusus"), "Sewa Aksesori Khusus");
  assert.throws(() => resolveSalesService("jengkar-media", "Wedding Makeup", ""));
  assert.throws(() => resolveSalesService("thephotoworks", "OTHER", ""));
});

test("qualified and closing won enforce their business requirements", () => {
  assert.match(validateSalesStageChange({ estimatedValue: 0, finalValue: null, toStage: SalesPortalOpportunityStage.QUALIFIED }) ?? "", /estimasi/);
  assert.match(validateSalesStageChange({ estimatedValue: 100000, finalValue: 0, toStage: SalesPortalOpportunityStage.CLOSING_WON }) ?? "", /nilai final/);
  assert.equal(validateSalesStageChange({ estimatedValue: 100000, finalValue: 90000, toStage: SalesPortalOpportunityStage.CLOSING_WON }), null);
});

test("cost and cohort metrics never divide by zero", () => {
  assert.equal(safeCostMetric(100000, 0), null);
  assert.equal(safeCostMetric(100000, 4), 25000);
  assert.equal(cohortConversionRate(0, 0), null);
  assert.equal(cohortConversionRate(10, 3), 30);
});
