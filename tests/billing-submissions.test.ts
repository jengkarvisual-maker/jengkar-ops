import assert from "node:assert/strict";
import test from "node:test";
import { AddonWorkType, BillingBrand } from "@prisma/client";

import {
  buildAddonTelegramMessage,
  buildReimbursementTelegramMessage,
  calculateAddonSubmissionTotal,
  getAddonWorkRate,
  getAddonWorkUnit,
} from "../lib/billing-submissions";

test("addon work master uses the expected rates and units", () => {
  const cases: Array<{
    type: AddonWorkType;
    quantity: number;
    expectedRate: number;
    expectedUnit: string;
    expectedTotal: number;
  }> = [
    {
      type: AddonWorkType.TAKE_CONTENT,
      quantity: 1,
      expectedRate: 15_000,
      expectedUnit: "konten",
      expectedTotal: 15_000,
    },
    {
      type: AddonWorkType.EDIT_CONTENT,
      quantity: 2,
      expectedRate: 15_000,
      expectedUnit: "konten",
      expectedTotal: 30_000,
    },
    {
      type: AddonWorkType.TALENT_CONTENT,
      quantity: 3,
      expectedRate: 25_000,
      expectedUnit: "konten",
      expectedTotal: 75_000,
    },
    {
      type: AddonWorkType.ASSIST_MAKEUP_WEDDING,
      quantity: 2,
      expectedRate: 100_000,
      expectedUnit: "assist",
      expectedTotal: 200_000,
    },
    {
      type: AddonWorkType.ASSIST_MAKEUP_OTHER,
      quantity: 2,
      expectedRate: 50_000,
      expectedUnit: "assist",
      expectedTotal: 100_000,
    },
    {
      type: AddonWorkType.MAKEUP_BY_TEAM,
      quantity: 2,
      expectedRate: 100_000,
      expectedUnit: "project",
      expectedTotal: 200_000,
    },
    {
      type: AddonWorkType.PHOTO_TPW,
      quantity: 2,
      expectedRate: 100_000,
      expectedUnit: "hari",
      expectedTotal: 200_000,
    },
    {
      type: AddonWorkType.PHOTO_PHS,
      quantity: 3,
      expectedRate: 100_000,
      expectedUnit: "hari",
      expectedTotal: 300_000,
    },
    {
      type: AddonWorkType.PHOTO_JV,
      quantity: 4,
      expectedRate: 100_000,
      expectedUnit: "hari",
      expectedTotal: 400_000,
    },
    {
      type: AddonWorkType.MEETING,
      quantity: 2,
      expectedRate: 15_000,
      expectedUnit: "meeting",
      expectedTotal: 30_000,
    },
  ];

  cases.forEach((item) => {
    assert.equal(getAddonWorkRate(item.type), item.expectedRate);
    assert.equal(getAddonWorkUnit(item.type), item.expectedUnit);
    assert.equal(calculateAddonSubmissionTotal(item.type, item.quantity), item.expectedTotal);
  });
});

test("reimbursement telegram message follows the requested structure", () => {
  const message = buildReimbursementTelegramMessage({
    name: "Zaka",
    transactionDate: new Date("2026-08-08T00:00:00+07:00"),
    reimbursementAmount: 150_000,
    brand: BillingBrand.JENGKAR_VISUAL,
    description: "Pembelian kebutuhan produksi shooting.",
    submittedAt: new Date("2026-08-08T14:30:00+07:00"),
  });

  assert.match(message, /REIMBURST BARU/);
  assert.match(message, /Nama: Zaka/);
  assert.match(message, /Nominal: Rp\s?150\.000/);
  assert.match(message, /Keperluan Brand: Jengkar Visual/);
  assert.match(message, /Pembelian kebutuhan produksi shooting\./);
  assert.match(message, /Submitted: .*WIB/);
});

test("add-on telegram message uses server-side rate and quantity", () => {
  const message = buildAddonTelegramMessage({
    name: "Zaka",
    transactionDate: new Date("2026-08-08T00:00:00+07:00"),
    brand: BillingBrand.THEPHOTOWORKS,
    addonType: AddonWorkType.PHOTO_TPW,
    quantity: 2,
    submittedAt: new Date("2026-08-08T20:15:00+07:00"),
    description: "Wedding project A.",
  });

  assert.match(message, /PEKERJAAN ADD ON BARU/);
  assert.match(message, /Nama: Zaka/);
  assert.match(message, /Keperluan Brand: thephotoworks/);
  assert.match(message, /Motret TPW/);
  assert.match(message, /2 hari/);
  assert.match(message, /Rp\s?100\.000 \/ hari/);
  assert.match(message, /Rp\s?200\.000/);
  assert.match(message, /Wedding project A\./);
});
