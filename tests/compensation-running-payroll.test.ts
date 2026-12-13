import assert from "node:assert/strict";
import test from "node:test";
import { BillingSubmissionStatus } from "@prisma/client";

import { shouldIncludeBillingSubmissionInRunningPayroll } from "../lib/compensation";

test("running payroll includes active unpaid billing submissions", () => {
  assert.equal(
    shouldIncludeBillingSubmissionInRunningPayroll({
      status: BillingSubmissionStatus.ACTIVE,
      isPaid: false,
      paymentReceiptItem: null,
    }),
    true,
  );
});

test("running payroll excludes paid billing submissions and receipt-linked submissions", () => {
  assert.equal(
    shouldIncludeBillingSubmissionInRunningPayroll({
      status: BillingSubmissionStatus.ACTIVE,
      isPaid: true,
      paymentReceiptItem: null,
    }),
    false,
  );
  assert.equal(
    shouldIncludeBillingSubmissionInRunningPayroll({
      status: BillingSubmissionStatus.ACTIVE,
      isPaid: false,
      paymentReceiptItem: { receiptId: "receipt_1" },
    }),
    false,
  );
});

test("running payroll excludes canceled billing submissions", () => {
  assert.equal(
    shouldIncludeBillingSubmissionInRunningPayroll({
      status: BillingSubmissionStatus.CANCELED,
      isPaid: false,
      paymentReceiptItem: null,
    }),
    false,
  );
});
