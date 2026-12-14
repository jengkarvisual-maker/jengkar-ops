"use client";

import { useMemo, useState } from "react";
import { Banknote, CalendarCheck2, ChartNoAxesCombined, Clock3, Download } from "lucide-react";

import { FormSubmitButton } from "@/components/form-submit-button";
import { formatCurrency, formatHours, formatScore } from "@/lib/utils";
import type { DashboardUser, SlipGajiData } from "@/types/dashboard";

type SlipGajiPanelClientProps = {
  teamUsers: DashboardUser[];
  data: SlipGajiData;
};

function parseMoneyInput(value: string) {
  const normalized = value.replace(/[^\d]/g, "");

  if (!normalized) {
    return 0;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="ui-surface border-dashed px-5 py-8 text-center">
      <p className="text-lg font-semibold text-foreground">{title}</p>
      <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-muted">{description}</p>
    </div>
  );
}

function SummaryRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line/70 py-3 first:border-t-0 first:pt-0 last:pb-0">
      <span className={strong ? "text-sm font-semibold text-foreground" : "text-sm text-muted"}>{label}</span>
      <span className={strong ? "text-sm font-semibold text-foreground" : "text-sm text-foreground"}>{value}</span>
    </div>
  );
}

function MoneyField({
  label,
  helper,
  value,
  onChange,
}: {
  label: string;
  helper?: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      <input
        className="ui-input"
        inputMode="numeric"
        onChange={(event) => onChange(parseMoneyInput(event.currentTarget.value))}
        placeholder="0"
        type="text"
        value={value > 0 ? String(value) : ""}
      />
      <p className="text-xs text-muted">{helper ?? formatCurrency(value)}</p>
    </label>
  );
}

function SectionHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Banknote;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">
        <Icon aria-hidden="true" size={18} strokeWidth={2.2} />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
      </div>
    </div>
  );
}

export function SlipGajiPanelClient({ teamUsers, data }: SlipGajiPanelClientProps) {
  const [baseSalary, setBaseSalary] = useState(data.earningSummary?.basePay ?? 0);
  const defaultOvertimeRate =
    data.overtimeTotalHours > 0 && data.earningSummary?.overtimeAmount
      ? Math.round(data.earningSummary.overtimeAmount / data.overtimeTotalHours)
      : 0;
  const [overtimeRate, setOvertimeRate] = useState(defaultOvertimeRate);
  const [monthlyRevenue, setMonthlyRevenue] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const totalOvertimePay = useMemo(
    () => data.overtimeTotalHours * overtimeRate,
    [data.overtimeTotalHours, overtimeRate],
  );
  const revenueFee = useMemo(() => Math.round(monthlyRevenue * 0.1), [monthlyRevenue]);

  const totalMonthlyIncome = useMemo(
    () => baseSalary + totalOvertimePay + (data.earningSummary?.addonAmount ?? 0) + data.bonusKpi + revenueFee,
    [baseSalary, totalOvertimePay, data.earningSummary?.addonAmount, data.bonusKpi, revenueFee],
  );
  const salaryTransferEstimate = useMemo(
    () => baseSalary + data.bonusKpi + revenueFee,
    [baseSalary, data.bonusKpi, revenueFee],
  );

  const canExport = Boolean(data.selectedUserId && data.selectedMonthKey && !isExporting);

  async function handleExportPdf() {
    if (!canExport) {
      return;
    }

    setIsExporting(true);
    setExportError(null);

    try {
      const response = await fetch("/api/slip-gaji/export", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: data.selectedUserId,
          monthKey: data.selectedMonthKey,
          baseSalary,
          overtimeRate,
          monthlyRevenue,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(payload?.message ?? "Export PDF gagal dibuat.");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = `slip-gaji-${data.selectedUserName?.replace(/\s+/g, "-").toLowerCase() ?? "karyawan"}-${data.selectedMonthKey}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Export PDF gagal dibuat.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <form action="/dashboard" className="grid gap-3 rounded-[24px] border border-line bg-surface p-4 md:p-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)_auto] xl:items-end">
        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Nama karyawan</span>
          <select className="ui-select" defaultValue={data.selectedUserId} name="slipUser">
            <option value="">Pilih karyawan</option>
            {teamUsers.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Bulan</span>
          <select className="ui-select" defaultValue={data.selectedMonthKey} name="slipMonth">
            {data.monthOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <FormSubmitButton className="ui-button-secondary button-press" pendingLabel="Memuat...">
            Terapkan
          </FormSubmitButton>
        </div>
        <input name="tab" type="hidden" value="slip" />
      </form>

      {!data.selectedUserId ? (
        <EmptyState
          title="Pilih karyawan terlebih dahulu"
          description="Setelah karyawan dipilih, sistem akan menampilkan data absensi, lembur, KPI, bonus KPI, dan ringkasan gaji untuk bulan yang dipilih."
        />
      ) : (
        <>
          <section className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-4">
            <article className="ui-card p-4 md:p-5">
              <SectionHeading
                description="Terisi otomatis dari histori kompensasi yang aktif."
                icon={Banknote}
                title="Gaji Pokok / Upah Harian"
              />
              <div className="mt-4">
                {data.earningSummary ? (
                  <div className="mb-4 rounded-[18px] border border-line bg-white px-4 py-3 text-sm leading-6 text-muted">
                    <p className="font-semibold text-foreground">
                      {data.earningSummary.payScheme === "DAILY" ? "Harian" : "Bulanan"}
                    </p>
                    {data.earningSummary.payScheme === "DAILY" ? (
                      <p>
                        {data.earningSummary.paidDays} hari dibayar ×{" "}
                        {formatCurrency(data.earningSummary.dailyRate)}
                      </p>
                    ) : (
                      <p>{formatCurrency(data.earningSummary.monthlySalary)} / bulan</p>
                    )}
                  </div>
                ) : null}
                <MoneyField label="Nominal base pay" value={baseSalary} onChange={setBaseSalary} />
              </div>
            </article>

            <article className="ui-card p-4 md:p-5">
              <SectionHeading
                description={`Mengikuti data absensi pada ${data.selectedMonthLabel}.`}
                icon={Clock3}
                title="Uang Lembur"
              />
              <div className="mt-4 space-y-3">
                <SummaryRow label="Total jam lembur" value={formatHours(data.overtimeTotalHours)} />
                <MoneyField
                  helper={`Total otomatis: ${formatCurrency(totalOvertimePay)}`}
                  label="Harga lembur per jam"
                  value={overtimeRate}
                  onChange={setOvertimeRate}
                />
                <SummaryRow label="Total uang lembur" strong value={formatCurrency(totalOvertimePay)} />
              </div>
            </article>

            <article className="ui-card p-4 md:p-5">
              <SectionHeading
                description="Mengikuti simulasi bonus pada periode terpilih."
                icon={ChartNoAxesCombined}
                title="Bonus KPI"
              />
              <div className="mt-4 space-y-3">
                <SummaryRow label="Bonus KPI" strong value={formatCurrency(data.bonusKpi)} />
                <SummaryRow
                  label="Bonus pool acuan"
                  value={data.financeBonusPool > 0 ? formatCurrency(data.financeBonusPool) : "Rp0"}
                />
                {data.bonusKpiMessage ? (
                  <p className="rounded-[18px] border border-line bg-white px-4 py-3 text-sm leading-6 text-muted">
                    {data.bonusKpiMessage}
                  </p>
                ) : null}
              </div>
            </article>

            <article className="ui-card p-4 md:p-5">
              <SectionHeading
                description="Diisi manual dan dihitung 10% dari omzet bulan terpilih."
                icon={CalendarCheck2}
                title="Fee Omzet"
              />
              <div className="mt-4 space-y-3">
                <MoneyField
                  helper={`Fee omzet 10%: ${formatCurrency(revenueFee)}`}
                  label="Omzet bulan ini"
                  value={monthlyRevenue}
                  onChange={setMonthlyRevenue}
                />
                <SummaryRow label="Fee omzet 10%" strong value={formatCurrency(revenueFee)} />
              </div>
            </article>
          </section>

          <section className="grid gap-4 xl:grid-cols-[minmax(0,0.82fr)_minmax(360px,1.18fr)] xl:items-start">
            <div className="space-y-4">
              <article className="ui-card p-4 md:p-5">
                <h2 className="text-lg font-semibold text-foreground">Rekap Absensi Bulanan</h2>
                <div className="mt-4 space-y-2">
                  <SummaryRow label="Check in tepat waktu" value={`${data.attendanceRecap.onTime} kali`} />
                  <SummaryRow label="Check in terlambat" value={`${data.attendanceRecap.late} kali`} />
                  <SummaryRow
                    label="Check out di atas jam 17.00"
                    value={`${data.attendanceRecap.checkoutAfterFive} kali`}
                  />
                </div>
              </article>

              <article className="ui-card p-4 md:p-5">
                <h2 className="text-lg font-semibold text-foreground">KPI Karyawan</h2>
                <div className="mt-4 space-y-2">
                  <SummaryRow
                    label={`Nilai KPI ${data.selectedMonthLabel}`}
                    value={data.monthlyKpi ? formatScore(data.monthlyKpi.totalScore) : "Belum tersedia"}
                  />
                  <SummaryRow
                    label="Nilai rata-rata KPI"
                    value={data.averageKpi !== null ? formatScore(data.averageKpi) : "Belum tersedia"}
                  />
                </div>
              </article>

            </div>

            <article className="ui-panel overflow-hidden p-0 shadow-[0_22px_50px_rgba(31,54,76,0.08)] xl:sticky xl:top-4">
              <div className="bg-foreground px-5 py-6 text-white md:px-6">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/60">Estimasi Transfer Gaji</p>
                <p className="mt-2 text-[2rem] font-extrabold tracking-[-0.05em]">{formatCurrency(salaryTransferEstimate)}</p>
                <p className="mt-1 text-sm text-white/65">{data.selectedUserName} - {data.selectedMonthLabel}</p>
              </div>
              <div className="p-5 md:p-6">
                <div className="border-b border-line/80 pb-5">
                  <h2 className="text-[1.4rem] font-extrabold tracking-[-0.03em] text-foreground">Ringkasan Total Gaji</h2>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Ringkasan ini akan dipakai juga saat export slip gaji PDF.
                  </p>
                </div>
                <div className="space-y-2 pt-5">
                  <SummaryRow label="Gaji Pokok" value={formatCurrency(baseSalary)} />
                  <SummaryRow label="Total Uang Lembur" value={formatCurrency(totalOvertimePay)} />
                  <SummaryRow
                    label="Pekerjaan Add On"
                    value={formatCurrency(data.earningSummary?.addonAmount ?? 0)}
                  />
                  <SummaryRow label="Bonus KPI" value={formatCurrency(data.bonusKpi)} />
                  <SummaryRow label="Fee Omzet 10%" value={formatCurrency(revenueFee)} />
                  <SummaryRow label="Total Penghasilan Bulanan" strong value={formatCurrency(totalMonthlyIncome)} />
                  <SummaryRow
                    label="Reimbursement"
                    value={formatCurrency(data.earningSummary?.reimbursementAmount ?? 0)}
                  />
                  <SummaryRow
                    label="Estimasi Transfer Gaji"
                    value={formatCurrency(salaryTransferEstimate)}
                  />
                </div>
                <p className="mt-4 border-t border-line/70 pt-4 text-xs leading-5 text-muted">
                  Uang Lembur, Pekerjaan Add On, dan Reimbursement sudah diterima per minggu.
                </p>
                <div className="mt-5 flex flex-col gap-3">
                  <button
                    className="ui-button-primary button-press inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={!canExport}
                    onClick={handleExportPdf}
                    type="button"
                  >
                    <Download aria-hidden="true" size={17} />
                    {isExporting ? "Membuat PDF..." : "Export Slip Gaji PDF"}
                  </button>
                  {!data.selectedMonthKey || !data.selectedUserId ? (
                    <p className="text-xs text-warning">
                      Pilih nama karyawan dan bulan terlebih dahulu sebelum export.
                    </p>
                  ) : null}
                  {exportError ? <p className="text-xs text-warning">{exportError}</p> : null}
                </div>
              </div>
            </article>
          </section>
        </>
      )}
    </div>
  );
}
