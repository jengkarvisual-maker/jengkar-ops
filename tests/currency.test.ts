import assert from "node:assert/strict";
import test from "node:test";

import { formatRupiah, formatRupiahInput, normalizeRupiahDigits } from "../lib/currency";

test("rupiah display uses Indonesian thousands separators", () => {
  assert.equal(formatRupiah(15_000_000), "Rp 15.000.000");
  assert.equal(formatRupiah(0), "Rp 0");
});

test("rupiah input keeps only raw integer digits for form submission", () => {
  assert.equal(normalizeRupiahDigits("Rp 15.000.000"), "15000000");
  assert.equal(formatRupiahInput("15000000"), "Rp 15.000.000");
  assert.equal(formatRupiahInput("-15000000"), "Rp -15.000.000");
  assert.equal(formatRupiahInput(""), "");
});
