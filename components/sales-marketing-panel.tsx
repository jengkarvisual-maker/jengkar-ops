import {
  CommunicationChannel,
  MarketingActivityResult,
  MarketingActivityType,
  ProspectCategory,
  ProspectStatus,
  SalesActivityType,
  SalesMarketingManagerPaymentStatus,
  SalesTransactionStatus,
} from "@prisma/client";
import type { ReactNode } from "react";

import {
  saveMarketingActivityAction,
  saveSalesMarketingManagerDealAction,
  saveSalesMarketingManagerKpiAction,
  saveSalesMarketingProspectAction,
  saveSalesTransactionAction,
  syncSalesMarketingManagerAssignmentsAction,
  updateSalesMarketingPermissionAction,
} from "@/app/dashboard/actions";
import { EvidenceFileInput } from "@/components/evidence-file-input";
import { FormSubmitButton } from "@/components/form-submit-button";
import { getBillingBrandLabel } from "@/lib/billing-submissions";
import {
  COMMUNICATION_CHANNEL_LABELS,
  MARKETING_ACTIVITY_LABELS,
  MARKETING_RESULT_LABELS,
  PROSPECT_CATEGORY_LABELS,
  PROSPECT_STATUS_LABELS,
  SALES_ACTIVITY_LABELS,
  SALES_MARKETING_BRANDS,
  SALES_TRANSACTION_STATUS_LABELS,
} from "@/lib/sales-marketing";
import {
  MANAGER_KPI_TARGETS,
  calculateDailyMarketingScore,
} from "@/lib/sales-marketing-kpi";
import { formatCurrency, formatDate, formatDateInput } from "@/lib/utils";
import type {
  DashboardUser,
  SalesMarketingDailyChartRow,
  SalesMarketingEmployeeData,
  SalesMarketingOwnerData,
  SalesMarketingTeamContributionRow,
} from "@/types/dashboard";

function OptionList<T extends string>({
  labels,
  values,
}: {
  labels: Record<T, string>;
  values: readonly T[];
}) {
  return (
    <>
      {values.map((value) => (
        <option key={value} value={value}>
          {labels[value]}
        </option>
      ))}
    </>
  );
}

function Field({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <label className="space-y-1.5 text-sm font-semibold text-foreground">
      <span>{label}</span>
      {children}
    </label>
  );
}

const inputClass = "min-h-11 w-full rounded-2xl border border-line bg-white px-4 text-sm outline-none transition focus:border-foreground/30";
const textareaClass = `${inputClass} min-h-24 py-3 leading-6`;
const MONTH_OPTIONS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const TIME_OPTIONS = Array.from({ length: 48 }, (_, index) => {
  const hour = Math.floor(index / 2).toString().padStart(2, "0");
  const minute = index % 2 === 0 ? "00" : "30";
  return `${hour}:${minute}`;
});

function CompactDetails({
  children,
  title,
  description,
  defaultOpen = false,
}: {
  children: ReactNode;
  title: string;
  description?: string;
  defaultOpen?: boolean;
}) {
  return (
    <details className="group rounded-[24px] border border-line bg-white p-4" open={defaultOpen}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
        <span>
          <span className="block text-base font-extrabold text-foreground">{title}</span>
          {description ? <span className="mt-1 block text-sm leading-6 text-muted">{description}</span> : null}
        </span>
        <span className="rounded-full border border-line px-3 py-1 text-sm font-semibold text-foreground/70 group-open:bg-foreground group-open:text-white">
          Buka
        </span>
      </summary>
      <div className="mt-4 border-t border-line pt-4">{children}</div>
    </details>
  );
}

function SummaryCards({ data }: { data: SalesMarketingEmployeeData | SalesMarketingOwnerData }) {
  const isOwner = "selectedUserId" in data;
  const cards = [
    ["Aktivitas", data.summary.marketingActivities.toString(), isOwner ? `Aktivitas marketing pada ${data.monthLabel}` : "Aktivitas marketing 30 hari terakhir"],
    ["Prospek", data.summary.prospects.toString(), isOwner ? `Prospek pada ${data.monthLabel}` : "Prospek aktif yang tercatat"],
    ["Follow up", data.summary.followUps.toString(), isOwner ? `Follow up pada ${data.monthLabel}` : "Jadwal follow up terbuka"],
    ["Sales", formatCurrency(data.summary.revenue), isOwner ? "Uang diterima dari DP dan pelunasan, tidak menghitung penawaran ganda" : "Nominal transaksi tercatat"],
  ];

  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(([label, value, description]) => (
        <article className="rounded-[24px] border border-line bg-white p-4" key={label}>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
          <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-foreground">{value}</p>
          <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
        </article>
      ))}
    </section>
  );
}

function StackedBarChart({
  title,
  description,
  rows,
  valueLabel,
}: {
  title: string;
  description: string;
  rows: SalesMarketingDailyChartRow[];
  valueLabel?: (value: number) => string;
}) {
  const maxValue = Math.max(...rows.map((row) => row.total), 1);
  const hasData = rows.some((row) => row.total > 0);

  return (
    <article className="rounded-[24px] border border-line bg-white p-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-extrabold text-foreground">{title}</h3>
        <p className="text-sm leading-6 text-muted">{description}</p>
      </div>
      {hasData ? (
        <div className="mt-5 overflow-x-auto pb-2">
          <div className="flex min-w-[920px] items-end gap-1.5">
            {rows.map((row) => {
              const height = Math.max(8, Math.round((row.total / maxValue) * 100));

              return (
                <div className="flex min-w-0 flex-1 flex-col items-center gap-2" key={row.dateKey}>
                  <div className="flex h-40 w-full items-end rounded-2xl bg-surface px-1 py-1">
                    <div
                      aria-label={`${row.label}: ${valueLabel ? valueLabel(row.total) : row.total}`}
                      className="flex w-full flex-col-reverse overflow-hidden rounded-xl"
                      style={{ height: `${height}%` }}
                      title={`${row.label}: ${valueLabel ? valueLabel(row.total) : row.total}`}
                    >
                      {row.segments.length ? (
                        row.segments.map((segment) => (
                          <span
                            aria-label={`${segment.label}: ${valueLabel ? valueLabel(segment.value) : segment.value}`}
                            className="block w-full"
                            key={segment.key}
                            style={{
                              backgroundColor: segment.color,
                              height: `${Math.max(8, (segment.value / row.total) * 100)}%`,
                            }}
                            title={segment.tooltip}
                          />
                        ))
                      ) : (
                        <span className="block h-full w-full bg-line" />
                      )}
                    </div>
                  </div>
                  <span className="w-full truncate text-center text-[0.65rem] font-semibold text-muted">
                    {row.label}
                  </span>
                  <span className="text-[0.68rem] font-extrabold text-foreground">
                    {valueLabel ? valueLabel(row.total) : row.total}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-dashed border-line bg-surface p-5 text-center text-sm leading-6 text-muted">
          Grafik akan terisi otomatis setelah ada aktivitas pada periode ini.
        </div>
      )}
    </article>
  );
}

function ChartLegend({ rows }: { rows: SalesMarketingDailyChartRow[] }) {
  const segments = new Map<string, { label: string; color: string }>();
  rows.forEach((row) => row.segments.forEach((segment) => segments.set(segment.key, segment)));

  if (segments.size === 0) return null;

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {Array.from(segments.values()).map((segment) => (
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-muted" key={segment.label}>
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: segment.color }} />
          {segment.label}
        </span>
      ))}
    </div>
  );
}

function TeamContributionChart({
  rows,
}: {
  rows: SalesMarketingTeamContributionRow[];
}) {
  const maxValue = Math.max(...rows.map((row) => row.total), 1);

  return (
    <article className="rounded-[24px] border border-line bg-white p-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-extrabold text-foreground">Grafik kontribusi tim</h3>
        <p className="text-sm leading-6 text-muted">
          Rumus: jumlah aktivitas marketing + jumlah laporan sales pada bulan terpilih. Karyawan terpilih diberi highlight.
        </p>
      </div>
      {rows.length > 0 ? (
        <div className="mt-5 overflow-x-auto pb-2">
          <div className="flex min-w-[520px] items-end gap-3">
            {rows.map((row) => {
              const height = row.total > 0 ? Math.max(8, Math.round((row.total / maxValue) * 100)) : 4;

              return (
                <div className="flex min-w-0 flex-1 flex-col items-center gap-2" key={row.userId}>
                  <div className="flex h-40 w-full items-end rounded-2xl bg-surface px-2 py-2">
                    <div
                      aria-label={`${row.name}: ${row.total}`}
                      className={`w-full rounded-xl ${row.highlighted ? "bg-foreground" : "bg-foreground/70"}`}
                      style={{ height: `${height}%` }}
                      title={`${row.name}: ${row.marketingActivities} aktivitas + ${row.transactions} sales`}
                    />
                  </div>
                  <span className={`w-full truncate text-center text-xs font-extrabold ${row.highlighted ? "text-foreground" : "text-muted"}`}>
                    {row.name}
                  </span>
                  <span className="text-xs font-extrabold text-foreground">{row.total}</span>
                  <span className="text-center text-[0.68rem] leading-4 text-muted">
                    {row.marketingActivities} aktivitas<br />{row.transactions} sales
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-dashed border-line bg-surface p-5 text-center text-sm leading-6 text-muted">
          Grafik kontribusi akan terisi setelah ada aktivitas atau sales pada periode ini.
        </div>
      )}
    </article>
  );
}

function OwnerActionGrid({ data }: { data: SalesMarketingOwnerData }) {
  return (
    <section className="grid gap-4 xl:grid-cols-3">
      <CompactDetails defaultOpen title="Monitoring Sales & Marketing" description="Pantau laporan marketing, prospek, dan transaksi sales dari tim.">
        <DataList data={data} />
      </CompactDetails>
      <CompactDetails title="Input owner" description="Owner bisa menambahkan data untuk karyawan Sales & Marketing bila diperlukan.">
        <div className="space-y-4">
          <ProspectForm data={data} isOwner />
        </div>
      </CompactDetails>
      <CompactDetails title="Pengaturan akses" description="Akses ditentukan lewat user ID, bukan nama tampilan.">
        <AccessManager employees={data.employees} />
      </CompactDetails>
    </section>
  );
}

function OwnerCharts({ data }: { data: SalesMarketingOwnerData }) {
  return (
    <section className="space-y-4">
      <StackedBarChart
        description={`Jumlah aktivitas marketing harian pada ${data.monthLabel}. Tanggal kosong tetap bernilai 0.`}
        rows={data.charts.marketing}
        title="Grafik aktivitas marketing"
      />
      <ChartLegend rows={data.charts.marketing} />
      <StackedBarChart
        description={`Nominal sales harian pada ${data.monthLabel}. Penawaran/closing ditampilkan sebagai pipeline, DP/pelunasan sebagai uang diterima.`}
        rows={data.charts.sales}
        title="Grafik nominal sales"
        valueLabel={(value) => (value > 0 ? formatCurrency(value) : "0")}
      />
      <ChartLegend rows={data.charts.sales} />
      <TeamContributionChart rows={data.charts.teamContribution} />
    </section>
  );
}

function BrandOptions() {
  return (
    <>
      {SALES_MARKETING_BRANDS.map((brand) => (
        <option key={brand.value} value={brand.value}>
          {brand.label}
        </option>
      ))}
    </>
  );
}

function EvidenceLink({ url, fileName }: { fileName?: string | null; url?: string | null }) {
  if (!url) return null;
  const isMock = url.startsWith("mock-drive://");

  return isMock ? (
    <span className="mt-3 inline-flex w-fit rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-muted">
      Mock lokal: {fileName ?? "file tersimpan"}
    </span>
  ) : (
    <a
      className="mt-3 inline-flex w-fit rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-foreground transition hover:border-foreground/30"
      href={url}
      rel="noreferrer"
      target="_blank"
    >
      Lihat File{fileName ? `: ${fileName}` : ""}
    </a>
  );
}

const MANAGER_PAYMENT_STATUS_LABELS: Record<SalesMarketingManagerPaymentStatus, string> = {
  BELUM_DP: "Belum DP",
  SUDAH_DP: "Sudah DP",
  LUNAS: "Lunas",
};

function ManagerAssignmentNotice({ data }: { data: SalesMarketingEmployeeData | SalesMarketingOwnerData }) {
  const manager = data.managerKpi;

  if (manager.assignments.length === 0) {
    return (
      <div className="rounded-[24px] border border-dashed border-line bg-white p-5 text-sm leading-6 text-muted">
        Belum ada assignment manager aktif. Karyawan biasa tidak mendapat akses input KPI Manager secara otomatis.
      </div>
    );
  }

  return (
    <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {manager.assignments.map((assignment) => (
        <article className="rounded-[24px] border border-line bg-white p-4" key={assignment.id}>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Manager Brand</p>
          <p className="mt-2 text-xl font-extrabold text-foreground">{assignment.displayName || assignment.user.name}</p>
          <p className="text-sm leading-6 text-muted">{assignment.user.email}</p>
          <div className="mt-3 rounded-2xl bg-surface p-3 text-sm font-semibold text-foreground">
            {getBillingBrandLabel(assignment.brand)}
          </div>
          <p className="mt-3 text-xs leading-5 text-muted">
            Aktivasi KPI baru: {assignment.activationDate ? formatDate(assignment.activationDate) : data.managerKpi.activationDate}
          </p>
        </article>
      ))}
    </section>
  );
}

function ManagerKpiSummaryCards({ data }: { data: SalesMarketingEmployeeData | SalesMarketingOwnerData }) {
  const summary = data.managerKpi.summary;
  const cards = [
    ["Rata-rata KPI Marketing", `${summary.averageMarketingKpi}%`, "Skor kepatuhan kategori, maksimal 100% per kategori."],
    ["Approaching", summary.totalApproaching.toString(), "Total approaching pada periode terpilih."],
    ["Deal", summary.dealCount.toString(), "Pekerjaan dealing dengan kontrak."],
    ["Nilai kontrak", formatCurrency(summary.totalContractValue), "Total nilai kontrak tercatat."],
    ["Uang diterima", formatCurrency(summary.totalAmountReceived), "DP/pelunasan yang sudah diterima."],
    ["Piutang", formatCurrency(summary.totalReceivable), "Sisa nilai kontrak belum diterima."],
  ];

  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map(([label, value, description]) => (
        <article className="rounded-[24px] border border-line bg-white p-4" key={label}>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
          <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-foreground">{value}</p>
          <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
        </article>
      ))}
    </section>
  );
}

function ManagerKpiDailyForm({ data }: { data: SalesMarketingEmployeeData | SalesMarketingOwnerData }) {
  const manager = data.managerKpi;
  const defaultAssignment = manager.assignments[0];

  if (!defaultAssignment) {
    return null;
  }

  return (
    <form action={saveSalesMarketingManagerKpiAction} className="space-y-4">
      <input name="employeeTab" type="hidden" value="sales-marketing" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Field label="Brand/assignment">
          <select className={inputClass} name="assignmentId" required>
            {manager.assignments.map((assignment) => (
              <option key={assignment.id} value={assignment.id}>
                {assignment.displayName || assignment.user.name} - {getBillingBrandLabel(assignment.brand)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tanggal aktivitas">
          <input className={inputClass} defaultValue={formatDateInput(new Date())} name="reportDate" required type="date" />
        </Field>
        <Field label="Mode simpan">
          <select className={inputClass} name="saveMode" defaultValue="complete">
            <option value="complete">Simpan lengkap jika bukti cukup</option>
            <option value="draft">Simpan draft</option>
          </select>
        </Field>
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        {MANAGER_KPI_TARGETS.map((target) => (
          <article className="rounded-[24px] border border-line bg-white p-4" key={target.category}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-extrabold text-foreground">{target.label}</p>
                <p className="mt-1 text-sm leading-6 text-muted">Target minimum: {target.target}</p>
              </div>
              <span className="ui-pill px-3 py-1 text-xs">{target.shortLabel}</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-[140px_1fr]">
              <Field label="Realisasi">
                <input className={inputClass} defaultValue="0" min="0" name={`actual_${target.category}`} type="number" />
              </Field>
              <Field label="Bukti screenshot/foto/PDF">
                <input
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className={inputClass}
                  multiple
                  name={`evidence_${target.category}`}
                  type="file"
                />
              </Field>
            </div>
            <Field label="Catatan kategori">
              <textarea className={textareaClass} name={`note_${target.category}`} placeholder="Opsional. Contoh: akun yang dikomentari, nama vendor, atau detail follow-up." />
            </Field>
          </article>
        ))}
      </div>
      <Field label="Catatan laporan harian">
        <textarea className={textareaClass} name="note" placeholder="Opsional." />
      </Field>
      <FormSubmitButton className="button-press ui-button-primary" pendingLabel="Menyimpan KPI...">
        Simpan KPI Marketing
      </FormSubmitButton>
    </form>
  );
}

function ManagerSalesDealForm({ data }: { data: SalesMarketingEmployeeData | SalesMarketingOwnerData }) {
  const assignments = data.managerKpi.assignments;

  if (assignments.length === 0) return null;

  return (
    <form action={saveSalesMarketingManagerDealAction} className="grid gap-4 lg:grid-cols-2">
      <input name="employeeTab" type="hidden" value="sales-marketing" />
      <Field label="Brand/assignment">
        <select className={inputClass} name="assignmentId" required>
          {assignments.map((assignment) => (
            <option key={assignment.id} value={assignment.id}>
              {assignment.displayName || assignment.user.name} - {getBillingBrandLabel(assignment.brand)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Tanggal dealing">
        <input className={inputClass} defaultValue={formatDateInput(new Date())} name="dealDate" required type="date" />
      </Field>
      <Field label="Nama klien/vendor/perusahaan">
        <input className={inputClass} name="clientName" required />
      </Field>
      <Field label="Perusahaan/instansi">
        <input className={inputClass} name="companyName" />
      </Field>
      <Field label="Jenis pekerjaan">
        <input className={inputClass} name="jobType" required />
      </Field>
      <Field label="Nomor atau nama kontrak">
        <input className={inputClass} name="contractNumber" />
      </Field>
      <Field label="Nilai kontrak">
        <input className={inputClass} defaultValue="0" min="0" name="contractValue" required type="number" />
      </Field>
      <Field label="Uang sudah diterima">
        <input className={inputClass} defaultValue="0" min="0" name="amountReceived" required type="number" />
      </Field>
      <Field label="Status pembayaran">
        <select className={inputClass} name="paymentStatus" required>
          {Object.values(SalesMarketingManagerPaymentStatus).map((status) => (
            <option key={status} value={status}>
              {MANAGER_PAYMENT_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="File kontrak">
        <input accept="image/jpeg,image/png,image/webp,application/pdf" className={inputClass} multiple name="contractFile" type="file" />
      </Field>
      <Field label="Sumber prospek">
        <input className={inputClass} name="prospectSource" />
      </Field>
      <Field label="Pihak approaching pertama">
        <input className={inputClass} name="firstApproachBy" />
      </Field>
      <Field label="Tanggal approaching">
        <input className={inputClass} name="firstApproachDate" type="date" />
      </Field>
      <Field label="Catatan">
        <textarea className={textareaClass} name="note" />
      </Field>
      <div className="rounded-2xl border border-line bg-surface p-4 text-sm leading-6 text-muted lg:col-span-2">
        Data dinyatakan lengkap setelah file kontrak berhasil diunggah. Tanpa kontrak, data tersimpan sebagai draft agar tidak hilang.
      </div>
      <FormSubmitButton className="button-press ui-button-secondary lg:col-span-2" pendingLabel="Menyimpan sales...">
        Simpan KPI Sales
      </FormSubmitButton>
    </form>
  );
}

function ManagerHistory({ data }: { data: SalesMarketingEmployeeData | SalesMarketingOwnerData }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-3">
        <h3 className="text-base font-extrabold text-foreground">Riwayat KPI Marketing</h3>
        {data.managerKpi.reports.slice(0, 12).map((report) => {
          const score = calculateDailyMarketingScore(report.details);

          return (
            <article className="rounded-2xl border border-line bg-white p-4" key={report.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-extrabold text-foreground">{formatDate(report.reportDate)}</p>
                  <p className="text-sm leading-6 text-muted">
                    {report.assignment.displayName} - {getBillingBrandLabel(report.brand)}
                  </p>
                </div>
                <span className="ui-pill px-3 py-1 text-xs">{report.status}</span>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-foreground">{score.scorePercent}%</p>
              <p className="text-sm leading-6 text-muted">{score.achievedCount} dari {score.categoryCount} kategori tercapai.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {score.rows.map((row) => (
                  <div className="rounded-2xl bg-surface p-3 text-xs leading-5" key={row.category}>
                    <p className="font-bold text-foreground">{row.label}</p>
                    <p className="text-muted">{row.actual}/{row.target} - {row.status}</p>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
        {data.managerKpi.reports.length === 0 ? <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">Belum ada laporan KPI Marketing pada periode ini.</p> : null}
      </div>
      <div className="space-y-3">
        <h3 className="text-base font-extrabold text-foreground">Riwayat KPI Sales</h3>
        {data.managerKpi.salesDeals.slice(0, 12).map((deal) => (
          <article className="rounded-2xl border border-line bg-white p-4" key={deal.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-extrabold text-foreground">{deal.clientName}</p>
                <p className="text-sm leading-6 text-muted">
                  {formatDate(deal.dealDate)} - {deal.assignment.displayName} - {getBillingBrandLabel(deal.brand)}
                </p>
              </div>
              <span className="ui-pill px-3 py-1 text-xs">{MANAGER_PAYMENT_STATUS_LABELS[deal.paymentStatus]}</span>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <p className="text-sm text-muted">Kontrak<br /><span className="font-extrabold text-foreground">{formatCurrency(deal.contractValue)}</span></p>
              <p className="text-sm text-muted">Diterima<br /><span className="font-extrabold text-foreground">{formatCurrency(deal.amountReceived)}</span></p>
              <p className="text-sm text-muted">Piutang<br /><span className="font-extrabold text-foreground">{formatCurrency(Math.max(deal.contractValue - deal.amountReceived, 0))}</span></p>
            </div>
            {deal.attachments.map((attachment) => (
              <EvidenceLink fileName={attachment.fileName} key={attachment.id} url={attachment.driveUrl} />
            ))}
          </article>
        ))}
        {data.managerKpi.salesDeals.length === 0 ? <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">Belum ada deal sales pada periode ini.</p> : null}
      </div>
    </div>
  );
}

function OwnerManagerTable({ data }: { data: SalesMarketingOwnerData }) {
  return (
    <div className="overflow-x-auto rounded-[24px] border border-line bg-white">
      <table className="w-full min-w-[980px] text-left text-sm">
        <thead className="bg-surface text-xs uppercase tracking-[0.12em] text-muted">
          <tr>
            <th className="p-4">Manager</th>
            <th className="p-4">Brand</th>
            <th className="p-4">KPI Marketing</th>
            <th className="p-4">Approach</th>
            <th className="p-4">Follow Up</th>
            <th className="p-4">Deal</th>
            <th className="p-4">Nilai kontrak</th>
            <th className="p-4">Diterima</th>
            <th className="p-4">Konversi</th>
          </tr>
        </thead>
        <tbody>
          {data.managerKpi.ownerRows.map((row) => (
            <tr className="border-t border-line" key={`${row.userId}-${row.brand}`}>
              <td className="p-4 font-extrabold text-foreground">{row.name}</td>
              <td className="p-4 text-muted">{row.brandLabel}</td>
              <td className="p-4 font-extrabold text-foreground">{row.kpiMarketing}%</td>
              <td className="p-4">{row.approaching}</td>
              <td className="p-4">{row.followUp}</td>
              <td className="p-4">{row.dealCount}</td>
              <td className="p-4">{formatCurrency(row.contractValue)}</td>
              <td className="p-4">{formatCurrency(row.amountReceived)}</td>
              <td className="p-4">{row.conversionRate}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.managerKpi.ownerRows.length === 0 ? (
        <p className="p-5 text-sm text-muted">Belum ada assignment manager. Jalankan sinkronisasi assignment dari panel Owner.</p>
      ) : null}
    </div>
  );
}

function OperationalManagerPanel({ data }: { data: SalesMarketingEmployeeData }) {
  const summary = data.managerKpi.summary;
  const totalManagers = data.managerKpi.assignments.length;
  const reportsToday = new Set(
    data.managerKpi.reports
      .filter((report) => formatDateInput(report.reportDate) === formatDateInput(new Date()))
      .map((report) => report.userId),
  ).size;
  const notReportedToday = Math.max(totalManagers - reportsToday, 0);
  const cards = [
    ["Manager sudah isi hari ini", reportsToday.toString(), "Diambil otomatis dari laporan KPI manager brand hari ini."],
    ["Manager belum isi", notReportedToday.toString(), "Manager aktif yang belum punya laporan hari ini."],
    ["Manager capai target", summary.completeTargetManagers.toString(), "Jumlah manager dengan rata-rata KPI Marketing 100% pada periode ini."],
    ["Rata-rata KPI Marketing", `${summary.averageMarketingKpi}%`, "Rata-rata lima brand pada periode berjalan."],
    ["Approaching", summary.totalApproaching.toString(), "Total approaching lima brand."],
    ["Follow-up", summary.totalFollowUp.toString(), "Total follow-up lima brand."],
    ["Dealing", summary.dealCount.toString(), "Jumlah deal dengan kontrak pada periode ini."],
    ["Nilai kontrak", formatCurrency(summary.totalContractValue), "Total nilai kontrak lima brand."],
    ["Uang diterima", formatCurrency(summary.totalAmountReceived), "DP/pelunasan yang sudah diterima."],
    ["Masalah aktif", "0", "Modul temuan operasional siap dibuat sebagai penyimpanan additive."],
    ["Lewat deadline", "0", "Belum ada data temuan operasional berjalan."],
    ["Menunggu review Yongki", "0", "Review operasional tersimpan pada fase berikutnya."],
  ];

  return (
    <div className="space-y-4">
      <section className="rounded-[24px] border border-line bg-white p-5">
        <p className="ui-pill w-fit px-3 py-1 text-xs">Manager Operasional Rumah Jengkar</p>
        <h3 className="mt-3 text-xl font-extrabold text-foreground">Dashboard operasional semua brand</h3>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
          Yongki membaca KPI Marketing dan Sales lima manager brand secara read-only. Form input KPI pribadi Rumah Jengkar, approaching pribadi, follow-up pribadi, dan sales pribadi disembunyikan dari akun ini.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value, description]) => (
          <article className="rounded-[24px] border border-line bg-white p-4" key={label}>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
            <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-foreground">{value}</p>
            <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
          </article>
        ))}
      </section>

      <CompactDetails defaultOpen title="Dashboard Semua Brand" description="Ringkasan lima manager brand yang diawasi Yongki.">
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[1080px] text-left text-sm">
            <thead className="bg-surface text-xs uppercase tracking-[0.12em] text-muted">
              <tr>
                <th className="p-4">Manager</th>
                <th className="p-4">Brand</th>
                <th className="p-4">KPI Marketing</th>
                <th className="p-4">Kategori tercapai</th>
                <th className="p-4">Approach</th>
                <th className="p-4">Follow-up</th>
                <th className="p-4">Deal</th>
                <th className="p-4">Nilai kontrak</th>
                <th className="p-4">Uang diterima</th>
                <th className="p-4">Status review</th>
              </tr>
            </thead>
            <tbody>
              {data.managerKpi.ownerRows.map((row) => (
                <tr className="border-t border-line" key={`${row.userId}-${row.brand}`}>
                  <td className="p-4 font-extrabold text-foreground">{row.name}</td>
                  <td className="p-4 text-muted">{row.brandLabel}</td>
                  <td className="p-4 font-extrabold text-foreground">{row.kpiMarketing}%</td>
                  <td className="p-4">{row.achievedCategories}</td>
                  <td className="p-4">{row.approaching}</td>
                  <td className="p-4">{row.followUp}</td>
                  <td className="p-4">{row.dealCount}</td>
                  <td className="p-4">{formatCurrency(row.contractValue)}</td>
                  <td className="p-4">{formatCurrency(row.amountReceived)}</td>
                  <td className="p-4"><span className="ui-pill px-3 py-1 text-xs">Belum diperiksa</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CompactDetails>

      <CompactDetails defaultOpen title="Monitoring Manager" description="Alur review laporan manager. Yongki hanya memberi catatan dan meminta perbaikan, tidak mengubah angka KPI manager.">
        <ManagerHistory data={data} />
      </CompactDetails>

      <CompactDetails title="Temuan & Tindak Lanjut" description="Struktur pencatatan masalah operasional per brand.">
        <OperationalEmptyState title="Belum ada temuan operasional aktif" description="Modul penyimpanan temuan akan ditambahkan secara additive: nomor temuan, prioritas, PIC, deadline, status, lampiran, dan eskalasi Owner." />
      </CompactDetails>

      <CompactDetails title="Koordinasi & Evaluasi" description="Catatan briefing, evaluasi manager, keputusan, dan action item.">
        <OperationalEmptyState title="Belum ada catatan koordinasi" description="Satu koordinasi dapat memiliki beberapa action item dengan PIC dan deadline berbeda." />
      </CompactDetails>

      <CompactDetails title="Audit SOP" description="Audit operasional per brand dan tindak lanjut perbaikan.">
        <OperationalEmptyState title="Belum ada audit SOP periode ini" description="Checklist SOP akan dibuat fleksibel agar bisa dikembangkan Owner tanpa migration untuk setiap pertanyaan." />
      </CompactDetails>

      <CompactDetails title="Laporan kepada Owner" description="Laporan mingguan, bulanan, dan insidental untuk masalah kritis.">
        <OperationalEmptyState title="Belum ada laporan operasional Yongki" description="Status laporan: Draft, Dikirim ke Owner, Dibaca Owner, Perlu revisi, dan Disetujui." />
      </CompactDetails>
    </div>
  );
}

function OperationalEmptyState({ description, title }: { description: string; title: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface p-5 text-sm leading-6 text-muted">
      <p className="font-extrabold text-foreground">{title}</p>
      <p className="mt-1">{description}</p>
    </div>
  );
}

function LegacyArchive({ data }: { data: SalesMarketingOwnerData }) {
  return (
    <div className="space-y-3">
      <p className="text-sm leading-6 text-muted">
        Arsip ini membaca data Sales & Marketing lama secara read-only. Data di sini tidak ikut menghitung KPI Manager baru.
      </p>
      <DataList data={data} />
    </div>
  );
}

function MarketingForm({ driveFolderUrl }: { driveFolderUrl: string }) {
  return (
    <form action={saveMarketingActivityAction} className="grid gap-4 lg:grid-cols-2">
      <input name="employeeTab" type="hidden" value="sales-marketing" />
      <Field label="Tanggal">
        <input className={inputClass} defaultValue={formatDateInput(new Date())} name="activityDate" required type="date" />
      </Field>
      <Field label="Jam">
        <select className={inputClass} name="activityTime" defaultValue="">
          <option value="">Pilih jam aktivitas</option>
          {TIME_OPTIONS.map((time) => (
            <option key={time} value={time}>
              {time}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Brand">
        <select className={inputClass} name="brand" required>
          <BrandOptions />
        </select>
      </Field>
      <Field label="Jenis aktivitas">
        <select className={inputClass} name="activityType" required>
          <OptionList labels={MARKETING_ACTIVITY_LABELS} values={Object.values(MarketingActivityType)} />
        </select>
      </Field>
      <Field label="Jumlah aktivitas">
        <input className={inputClass} defaultValue="1" min="1" name="activityCount" required type="number" />
      </Field>
      <Field label="Jumlah respon">
        <input className={inputClass} defaultValue="0" min="0" name="responseCount" required type="number" />
      </Field>
      <Field label="Jumlah prospek baru">
        <input className={inputClass} defaultValue="0" min="0" name="prospectCount" required type="number" />
      </Field>
      <Field label="Hasil">
        <select className={inputClass} name="result" required>
          <OptionList labels={MARKETING_RESULT_LABELS} values={Object.values(MarketingActivityResult)} />
        </select>
      </Field>
      <Field label="Deskripsi aktivitas">
        <textarea className={textareaClass} name="description" required />
      </Field>
      <Field label="Link evidence Google Drive">
        <input className={inputClass} name="evidenceUrl" placeholder="https://drive.google.com/..." type="url" />
      </Field>
      <div className="lg:col-span-2">
        <EvidenceFileInput />
      </div>
      <div className="rounded-2xl border border-line bg-surface p-4 text-sm leading-6 text-muted lg:col-span-2">
        Pilih file bukti langsung dari aplikasi, atau gunakan <a className="font-semibold text-foreground underline" href={driveFolderUrl} rel="noreferrer" target="_blank">folder Google Drive</a> dan tempel link bila diperlukan. Laporan otomatis tercatat tanpa review Owner.
      </div>
      <div className="flex flex-col gap-3 sm:flex-row lg:col-span-2">
        <FormSubmitButton className="button-press ui-button-secondary" pendingLabel="Menyimpan...">
          Simpan laporan
        </FormSubmitButton>
      </div>
    </form>
  );
}

function ProspectForm({ data, isOwner = false }: { data: SalesMarketingEmployeeData | SalesMarketingOwnerData; isOwner?: boolean }) {
  const employees = "employees" in data ? data.employees.filter((user) => user.hasSalesMarketingAccess) : [];

  return (
    <form action={saveSalesMarketingProspectAction} className="grid gap-4 lg:grid-cols-2">
      <input name="employeeTab" type="hidden" value="sales-marketing" />
      {isOwner ? (
        <Field label="Pemilik prospek">
          <select className={inputClass} name="ownerUserId" required>
            {employees.map((user) => (
              <option key={user.id} value={user.id}>{user.name}</option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label="Nama client">
        <input className={inputClass} name="clientName" required />
      </Field>
      <Field label="Perusahaan/instansi">
        <input className={inputClass} name="companyName" />
      </Field>
      <Field label="Kategori">
        <select className={inputClass} name="category" required>
          <OptionList labels={PROSPECT_CATEGORY_LABELS} values={Object.values(ProspectCategory)} />
        </select>
      </Field>
      <Field label="Brand ditawarkan">
        <select className={inputClass} name="offeredBrand">
          <option value="">Belum ditentukan</option>
          <BrandOptions />
        </select>
      </Field>
      <Field label="PIC/kontak">
        <input className={inputClass} name="contactPerson" />
      </Field>
      <Field label="Channel">
        <select className={inputClass} name="contactChannel" required>
          <OptionList labels={COMMUNICATION_CHANNEL_LABELS} values={Object.values(CommunicationChannel)} />
        </select>
      </Field>
      <Field label="Nomor/link kontak">
        <input className={inputClass} name="contactValue" />
      </Field>
      <Field label="Kontak pertama">
        <input className={inputClass} name="firstContactedAt" type="date" />
      </Field>
      <Field label="Follow up berikutnya">
        <input className={inputClass} name="nextFollowUpAt" type="date" />
      </Field>
      <Field label="Status prospek">
        <select className={inputClass} name="status" required>
          <OptionList labels={PROSPECT_STATUS_LABELS} values={Object.values(ProspectStatus)} />
        </select>
      </Field>
      <Field label="Estimasi nilai project">
        <input className={inputClass} defaultValue="0" min="0" name="estimatedProjectValue" type="number" />
      </Field>
      <Field label="Link evidence Google Drive">
        <input className={inputClass} name="evidenceUrl" placeholder="https://drive.google.com/..." type="url" />
      </Field>
      <div className="lg:col-span-2">
        <EvidenceFileInput />
      </div>
      <Field label="Catatan">
        <textarea className={textareaClass} name="notes" />
      </Field>
      <div className="flex items-end">
        <FormSubmitButton className="button-press ui-button-primary" pendingLabel="Menyimpan...">
          Simpan prospek
        </FormSubmitButton>
      </div>
    </form>
  );
}

function SalesForm({ driveFolderUrl }: { driveFolderUrl: string }) {
  return (
    <form action={saveSalesTransactionAction} className="grid gap-4 lg:grid-cols-2">
      <input name="employeeTab" type="hidden" value="sales-marketing" />
      <Field label="Tanggal">
        <input className={inputClass} defaultValue={formatDateInput(new Date())} name="transactionDate" required type="date" />
      </Field>
      <Field label="Brand">
        <select className={inputClass} name="brand" required>
          <BrandOptions />
        </select>
      </Field>
      <Field label="Nama client">
        <input className={inputClass} name="clientName" required />
      </Field>
      <Field label="Nama project">
        <input className={inputClass} name="projectName" required />
      </Field>
      <Field label="Perusahaan/instansi">
        <input className={inputClass} name="companyName" />
      </Field>
      <Field label="Aktivitas sales">
        <select className={inputClass} name="activityType" required>
          <OptionList labels={SALES_ACTIVITY_LABELS} values={Object.values(SalesActivityType)} />
        </select>
      </Field>
      <Field label="Status transaksi">
        <select className={inputClass} name="status" required>
          <OptionList labels={SALES_TRANSACTION_STATUS_LABELS} values={Object.values(SalesTransactionStatus)} />
        </select>
      </Field>
      <Field label="Nomor penawaran/invoice (opsional)">
        <input className={inputClass} name="documentNumber" />
      </Field>
      <Field label="Total nilai project">
        <input className={inputClass} defaultValue="0" min="0" name="totalProjectValue" type="number" />
      </Field>
      <Field label="Nominal masuk">
        <input className={inputClass} defaultValue="0" min="0" name="amount" type="number" />
      </Field>
      <Field label="Metode pembayaran">
        <input className={inputClass} name="paymentMethod" />
      </Field>
      <Field label="Link evidence Google Drive">
        <input className={inputClass} name="evidenceUrl" placeholder="https://drive.google.com/..." type="url" />
      </Field>
      <div className="lg:col-span-2">
        <EvidenceFileInput />
      </div>
      <Field label="Catatan sales">
        <textarea className={textareaClass} name="note" />
      </Field>
      <div className="rounded-2xl border border-line bg-surface p-4 text-sm leading-6 text-muted">
        Untuk DP/pelunasan, upload bukti ke <a className="font-semibold text-foreground underline" href={driveFolderUrl} rel="noreferrer" target="_blank">Google Drive</a> lalu tempel linknya jika ada.
      </div>
      <div className="flex flex-col gap-3 sm:flex-row lg:col-span-2">
        <FormSubmitButton className="button-press ui-button-secondary" pendingLabel="Menyimpan...">
          Simpan laporan
        </FormSubmitButton>
      </div>
    </form>
  );
}

function DataList({ data }: { data: SalesMarketingEmployeeData | SalesMarketingOwnerData }) {
  return (
    <div className="grid gap-4 2xl:grid-cols-[0.55fr_0.45fr]">
      <div className="space-y-3">
        <h3 className="text-base font-extrabold text-foreground">Aktivitas terbaru</h3>
        {data.activities.slice(0, 8).map((row) => (
          <article className="rounded-2xl border border-line bg-white p-4" key={row.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-foreground">{MARKETING_ACTIVITY_LABELS[row.activityType]}</p>
                <p className="mt-1 text-sm text-muted">
                  {formatDate(row.activityDate)}{row.activityTime ? `, ${row.activityTime}` : ""} - {row.user.name}
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm leading-6 text-muted">{row.description}</p>
            <EvidenceLink fileName={row.evidenceFileName} url={row.evidenceDriveUrl ?? row.evidenceUrl} />
          </article>
        ))}
        {data.activities.length === 0 ? <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">Belum ada aktivitas marketing.</p> : null}
      </div>
      <div className="space-y-3">
        <h3 className="text-base font-extrabold text-foreground">Sales & follow up</h3>
        {data.prospects.slice(0, 5).map((row) => (
          <article className="rounded-2xl border border-line bg-white p-4" key={row.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-semibold text-foreground">{row.clientName}</p>
              <span className="ui-pill px-3 py-1 text-[0.68rem]">{PROSPECT_STATUS_LABELS[row.status]}</span>
            </div>
            <p className="mt-1 text-sm text-muted">{row.companyName || row.owner.name}</p>
            <p className="mt-2 text-sm text-muted">Follow up: {row.nextFollowUpAt ? formatDate(row.nextFollowUpAt) : "-"}</p>
            <EvidenceLink fileName={row.evidenceFileName} url={row.evidenceDriveUrl ?? row.evidenceUrl} />
          </article>
        ))}
        {data.transactions.slice(0, 5).map((row) => (
          <article className="rounded-2xl border border-line bg-white p-4" key={row.id}>
            <p className="font-semibold text-foreground">{row.projectName}</p>
            <p className="mt-1 text-sm text-muted">{formatDate(row.transactionDate)} - {row.user.name}</p>
            <p className="mt-2 text-sm font-semibold text-foreground">{formatCurrency(row.amount)}</p>
            <EvidenceLink fileName={row.evidenceFileName} url={row.evidenceDriveUrl ?? row.evidenceUrl} />
          </article>
        ))}
      </div>
    </div>
  );
}

function AccessManager({ employees }: { employees: Array<DashboardUser & { hasSalesMarketingAccess: boolean }> }) {
  return (
    <div className="grid gap-3 2xl:grid-cols-2">
      {employees.map((employee) => (
        <form action={updateSalesMarketingPermissionAction} className="rounded-2xl border border-line bg-white p-4" key={employee.id}>
          <input name="userId" type="hidden" value={employee.id} />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{employee.name}</p>
              <p className="truncate text-sm text-muted">{employee.email}</p>
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-semibold">
              <input defaultChecked={employee.hasSalesMarketingAccess} name="enabled" type="checkbox" />
              Aktif
            </label>
          </div>
          <FormSubmitButton className="button-press ui-button-secondary mt-4 w-full" pendingLabel="Menyimpan...">
            Simpan akses
          </FormSubmitButton>
        </form>
      ))}
    </div>
  );
}

function OwnerSalesMarketingFilters({ data }: { data: SalesMarketingOwnerData }) {
  const managerOptions = data.managerKpi.assignments.map((assignment) => assignment.user);
  const selectedManagerId = managerOptions.some((user) => user.id === data.selectedUserId)
    ? data.selectedUserId ?? ""
    : managerOptions[0]?.id ?? "";

  return (
    <form className="rounded-[24px] border border-line bg-white p-4" action="/dashboard">
      <input name="tab" type="hidden" value="sales-marketing" />
      <div className="grid gap-3 md:grid-cols-[1fr_180px_160px_auto] md:items-end">
        <Field label="Pilih Manager">
          <select className={inputClass} name="salesMarketingUser" defaultValue={selectedManagerId}>
            {managerOptions.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Bulan">
          <select className={inputClass} name="salesMarketingMonth" defaultValue={String(data.selectedMonth)}>
            {MONTH_OPTIONS.map((label, index) => (
              <option key={label} value={index + 1}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tahun">
          <select className={inputClass} name="salesMarketingYear" defaultValue={String(data.selectedYear)}>
            {data.availableYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </Field>
        <button className="button-press ui-button-primary min-h-11" type="submit">
          Tampilkan
        </button>
      </div>
    </form>
  );
}

function OwnerOverviewSection({ data }: { data: SalesMarketingOwnerData }) {
  const summary = data.managerKpi.summary;
  const totalManagers = data.managerKpi.assignments.length;
  const submittedManagers = new Set(data.managerKpi.reports.map((report) => report.userId)).size;
  const missingReports = Math.max(totalManagers - submittedManagers, 0);
  const cards = [
    ["Rata-rata KPI Marketing", `${summary.averageMarketingKpi}%`, "Hanya dihitung dari lima manager brand aktif. Yongki tidak masuk denominator."],
    ["Manager capai target", summary.completeTargetManagers.toString(), "Manager brand dengan rata-rata KPI Marketing 100% pada periode ini."],
    ["Belum mengisi laporan", missingReports.toString(), "Manager brand yang belum punya laporan KPI pada periode terpilih."],
    ["Approaching", summary.totalApproaching.toString(), "Total approaching lima brand."],
    ["Follow-up", summary.totalFollowUp.toString(), "Total follow-up lima brand."],
    ["Dealing", summary.dealCount.toString(), "Jumlah deal dengan kontrak."],
    ["Nilai kontrak", formatCurrency(summary.totalContractValue), "Total nilai kontrak manager brand."],
    ["Uang diterima", formatCurrency(summary.totalAmountReceived), "DP/pelunasan yang sudah diterima."],
    ["Piutang", formatCurrency(summary.totalReceivable), "Sisa nilai kontrak belum diterima."],
    ["Conversion rate", `${summary.conversionRate}%`, "Deal dibanding approaching pada periode yang sama."],
    ["KPI Operasional Yongki", "Belum aktif penuh", "Perhitungan operasional menunggu modul temuan, review, koordinasi, audit, dan laporan persisten."],
    ["Keputusan menunggu Owner", "0", "Belum ada modul keputusan Owner persisten pada fase ini."],
  ];

  return (
    <section className="space-y-4">
      <div className="rounded-[24px] border border-line bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="ui-pill w-fit px-3 py-1 text-xs">Overview Rumah Jengkar</p>
            <h3 className="mt-3 text-base font-extrabold text-foreground">Ringkasan Sales & Marketing</h3>
            <p className="mt-1 text-sm leading-6 text-muted">
              Data Marketing & Sales dipisahkan dari KPI Operasional Yongki. Grafik dan kartu menunjukkan tren periode, bukan klaim sebab-akibat otomatis.
            </p>
          </div>
          <form action={syncSalesMarketingManagerAssignmentsAction}>
            <FormSubmitButton className="button-press ui-button-secondary" pendingLabel="Sinkron...">
              Sinkron assignment manager
            </FormSubmitButton>
          </form>
        </div>
      </div>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value, description]) => (
          <article className="rounded-[24px] border border-line bg-white p-4" key={label}>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
            <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-foreground">{value}</p>
            <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
          </article>
        ))}
      </section>
    </section>
  );
}

function OwnerOperationalKpiSection({ data }: { data: SalesMarketingOwnerData }) {
  const weights = [
    ["Monitoring kinerja manager brand", "25%"],
    ["Tindak lanjut masalah operasional", "25%"],
    ["Koordinasi dan evaluasi manager", "20%"],
    ["Kepatuhan SOP dan perbaikan sistem", "15%"],
    ["Performa gabungan seluruh brand", "15%"],
  ];

  return (
    <div className="space-y-4">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {weights.map(([label, weight]) => (
          <article className="rounded-2xl border border-line bg-white p-4" key={label}>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
            <p className="mt-2 text-2xl font-extrabold text-foreground">{weight}</p>
            <p className="mt-1 text-sm leading-6 text-muted">Skor belum dihitung sampai modul operasional persisten aktif.</p>
          </article>
        ))}
      </section>
      <OperationalEmptyState
        title="KPI Operasional Yongki belum dihitung otomatis"
        description="Data temuan, review Yongki, koordinasi, audit SOP, laporan Owner, dan keputusan Owner belum memiliki tabel persisten. Dashboard tidak membuat data palsu dan tidak memasukkan Yongki ke KPI Marketing brand."
      />
      <section className="rounded-2xl border border-line bg-white p-4">
        <p className="font-extrabold text-foreground">Status lima manager brand yang diawasi</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.managerKpi.ownerRows.map((row) => (
            <article className="rounded-2xl bg-surface p-4" key={`${row.userId}-${row.brand}`}>
              <p className="font-extrabold text-foreground">{row.name}</p>
              <p className="text-sm text-muted">{row.brandLabel}</p>
              <p className="mt-2 text-sm leading-6 text-muted">KPI Marketing: <span className="font-bold text-foreground">{row.kpiMarketing}%</span></p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function OwnerAllManagersSummary({ data }: { data: SalesMarketingOwnerData }) {
  const rows = [
    {
      name: "Yongki",
      role: "Manager Operasional",
      unit: "Rumah Jengkar",
      type: "KPI Operasional",
      score: "Belum aktif penuh",
      status: "Dipisahkan dari KPI Marketing",
    },
    ...data.managerKpi.ownerRows.map((row) => ({
      name: row.name,
      role: "Manager Brand",
      unit: row.brandLabel,
      type: "Marketing & Sales",
      score: `${row.kpiMarketing}%`,
      status: row.kpiMarketing >= 100 ? "Target tercapai" : "Dalam pemantauan",
    })),
  ];

  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-white">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="bg-surface text-xs uppercase tracking-[0.12em] text-muted">
          <tr>
            <th className="p-4">Nama</th>
            <th className="p-4">Peran</th>
            <th className="p-4">Unit/Brand</th>
            <th className="p-4">Jenis KPI</th>
            <th className="p-4">Skor</th>
            <th className="p-4">Perhatian utama</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr className="border-t border-line" key={`${row.name}-${row.unit}`}>
              <td className="p-4 font-extrabold text-foreground">{row.name}</td>
              <td className="p-4">{row.role}</td>
              <td className="p-4 text-muted">{row.unit}</td>
              <td className="p-4"><span className="ui-pill px-3 py-1 text-xs">{row.type}</span></td>
              <td className="p-4 font-bold text-foreground">{row.score}</td>
              <td className="p-4 text-muted">{row.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SalesMarketingEmployeePanel({ data }: { data: SalesMarketingEmployeeData }) {
  if (!data.canAccess && !data.managerKpi.canManage) {
    return (
      <div className="rounded-[24px] border border-dashed border-line bg-white p-6 text-center text-sm leading-6 text-muted">
        Akses Sales & Marketing belum aktif untuk akun ini.
      </div>
    );
  }

  if (data.managerKpi.isOperationalManager) {
    return <OperationalManagerPanel data={data} />;
  }

  return (
    <div className="space-y-4">
      <ManagerAssignmentNotice data={data} />
      <ManagerKpiSummaryCards data={data} />
      <CompactDetails defaultOpen title="KPI Marketing" description="Isi seluruh kategori KPI harian dalam satu formulir. Kelebihan satu kategori tidak menutup kekurangan kategori lain.">
        <ManagerKpiDailyForm data={data} />
      </CompactDetails>
      <CompactDetails title="KPI Sales" description="Catat pekerjaan yang sudah dealing dan memiliki kontrak.">
        <ManagerSalesDealForm data={data} />
      </CompactDetails>
      <CompactDetails defaultOpen title="Riwayat" description={`${data.periodStart} sampai ${data.periodEnd}`}>
        <ManagerHistory data={data} />
      </CompactDetails>
    </div>
  );
}

export function SalesMarketingOwnerPanel({ data }: { data: SalesMarketingOwnerData }) {
  return (
    <div className="space-y-4">
      <OwnerSalesMarketingFilters data={data} />
      <OwnerOverviewSection data={data} />
      <CompactDetails defaultOpen title="KPI Manager Brand" description="Hanya lima manager brand. Yongki tidak tampil dan tidak dihitung pada rata-rata KPI Marketing.">
        <div className="space-y-4">
          <ManagerAssignmentNotice data={data} />
          <ManagerKpiSummaryCards data={data} />
          <OwnerManagerTable data={data} />
          <ManagerHistory data={data} />
        </div>
      </CompactDetails>
      <CompactDetails defaultOpen title="KPI Manager Operasional" description="Khusus Yongki. Rumus operasional terpisah dari KPI Marketing dan Sales manager brand.">
        <OwnerOperationalKpiSection data={data} />
      </CompactDetails>
      <CompactDetails title="Keputusan Owner" description="Pusat perhatian Owner untuk temuan kritis, laporan Yongki, revisi, dan persetujuan.">
        <OperationalEmptyState
          title="Belum ada keputusan Owner yang menunggu"
          description="Modul keputusan persisten belum aktif. Saat modul temuan/laporan Yongki ditambahkan, item Menunggu Owner akan tampil di sini dan dicatat ke audit log."
        />
      </CompactDetails>
      <CompactDetails title="Ringkasan Seluruh Manager" description="Ringkasan peran tanpa membuat ranking langsung antara KPI Operasional dan Marketing & Sales.">
        <OwnerAllManagersSummary data={data} />
      </CompactDetails>
      <CompactDetails title="Arsip Sales & Marketing Lama" description="Read-only untuk Owner. Tidak ikut menghitung KPI baru.">
        <LegacyArchive data={data} />
      </CompactDetails>
    </div>
  );
}
