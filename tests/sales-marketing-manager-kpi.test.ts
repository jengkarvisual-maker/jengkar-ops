import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  BillingBrand,
  SalesMarketingManagerKpiCategory,
  SalesMarketingManagerPaymentStatus,
} from "@prisma/client";

import {
  DEFAULT_SALES_MARKETING_MANAGER_ASSIGNMENTS,
  MANAGER_KPI_TARGETS,
  calculateDailyMarketingScore,
  validateSalesDealPayment,
} from "@/lib/sales-marketing-kpi";

describe("sales marketing manager KPI", () => {
  it("caps each category at 100 percent so one category cannot cover another", () => {
    const details = MANAGER_KPI_TARGETS.map((target) => ({
      category: target.category,
      targetCount: target.target,
      actualCount: target.category === SalesMarketingManagerKpiCategory.INSTAGRAM_COMMENT
        ? target.target * 10
        : 0,
    }));

    const score = calculateDailyMarketingScore(details);

    assert.equal(score.categoryCount, 8);
    assert.equal(score.achievedCount, 1);
    assert.equal(score.scorePercent, 12.5);
  });

  it("counts all categories as complete only when every target is reached", () => {
    const details = MANAGER_KPI_TARGETS.map((target) => ({
      category: target.category,
      targetCount: target.target,
      actualCount: target.target,
    }));

    const score = calculateDailyMarketingScore(details);

    assert.equal(score.achievedCount, 8);
    assert.equal(score.scorePercent, 100);
  });

  it("validates payment status and amount consistency", () => {
    assert.equal(
      validateSalesDealPayment({
        amountReceived: 1,
        contractValue: 10,
        paymentStatus: SalesMarketingManagerPaymentStatus.BELUM_DP,
      }),
      "Status Belum DP harus bernilai uang diterima Rp 0.",
    );
    assert.equal(
      validateSalesDealPayment({
        amountReceived: 11,
        contractValue: 10,
        paymentStatus: SalesMarketingManagerPaymentStatus.SUDAH_DP,
      }),
      "Uang diterima tidak boleh melebihi nilai kontrak.",
    );
    assert.equal(
      validateSalesDealPayment({
        amountReceived: 10,
        contractValue: 10,
        paymentStatus: SalesMarketingManagerPaymentStatus.LUNAS,
      }),
      null,
    );
  });

  it("keeps the latest manager to brand mapping", () => {
    const assignments = new Map(
      DEFAULT_SALES_MARKETING_MANAGER_ASSIGNMENTS.map((row) => [row.email, row.brand]),
    );

    assert.equal(assignments.get("yongki@rumahjengkar.com"), BillingBrand.RUMAH_JENGKAR_INTERNAL);
    assert.equal(assignments.get("cepi@rumahjengkar.com"), BillingBrand.JENGKAR_MEDIA);
    assert.equal(assignments.get("ndog@rumahjengkar.com"), BillingBrand.THEPHOTOWORKS);
    assert.equal(assignments.get("zaka@rumahjengkar.com"), BillingBrand.PHOTOHOMESTUDIO);
    assert.equal(assignments.get("nuz@rumahjengkar.com"), BillingBrand.BLISS_BY_PUY);
    assert.equal(assignments.get("nandha@rumahjengkar.com"), BillingBrand.WAJU_ATTIRE);
  });
});
