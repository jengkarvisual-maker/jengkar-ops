const RUPIAH_NUMBER_FORMATTER = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

export function normalizeRupiahDigits(value?: number | string | null) {
  const digits = String(value ?? "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits;
}

export function formatRupiah(value: number) {
  const safeValue = Number.isFinite(value) ? Math.round(value) : 0;
  return `Rp ${RUPIAH_NUMBER_FORMATTER.format(safeValue)}`;
}

export function formatRupiahInput(value?: number | string | null) {
  const isNegative = String(value ?? "").trim().startsWith("-");
  const digits = normalizeRupiahDigits(value);

  if (!digits) {
    return "";
  }

  return `Rp ${isNegative ? "-" : ""}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}
