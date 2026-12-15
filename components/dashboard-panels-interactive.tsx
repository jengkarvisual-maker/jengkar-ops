import type { ReactNode } from "react";
import { AttendanceOvertimeStatus, AttendanceStatus, StopCardStatus } from "@prisma/client";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Sparkles,
} from "lucide-react";

import {
  createProgressFromPlannerAction,
  createProgressAction,
  cancelAttendanceOvertimeAction,
  reviewAttendanceOvertimeAction,
  saveFinanceAction,
  submitAttendanceCorrectionAction,
  submitStopCardAction,
  syncCurrentMonthKpiAction,
  updateAttendancePayValueAction,
  updateStopCardStatusAction,
  updateEmployeeProgressAction,
} from "@/app/dashboard/actions";
import { AttendanceConfirmationActions } from "@/components/attendance-confirmation-actions";
import { CollapsibleCardSection } from "@/components/collapsible-card-section";
import { CompletedProgressRecapClient } from "@/components/completed-progress-recap-client";
import { DailyWorklistPopup } from "@/components/daily-worklist-popup";
import { LockKpiMonthForm } from "@/components/lock-kpi-month-form";
import { KpiTrendChart } from "@/components/kpi-trend-chart";
import { ManagerProgressList, type ManagerProgressItem } from "@/components/manager-progress-list";
import { SlipGajiPanelClient } from "@/components/slip-gaji-panel-client";
import { FormSubmitButton } from "@/components/form-submit-button";
import { OwnerStopCardHideForm } from "@/components/owner-stop-card-hide-form";
import { PlannerCalendarPanel } from "@/components/planner-calendar-panel";
import {
  SalesMarketingEmployeePanel,
  SalesMarketingOwnerPanel,
} from "@/components/sales-marketing-panel";
import { JOB_OPTIONS } from "@/lib/job-catalog";
import {
  arrivalStatusLabel,
  departureStatusLabel,
  overtimeStatusLabel,
} from "@/lib/attendance-v2";
import {
  BILLING_BRAND_OPTIONS,
  CANCELLATION_REASON_OPTIONS,
  getBillingBrandLabel,
  getCancellationReasonLabel,
} from "@/lib/billing-submissions";
import {
  formatCurrency,
  formatDate,
  formatDateInput,
  formatDateTime,
  formatHours,
  formatMonthYear,
  formatScore,
  formatTime,
  startOfDay,
} from "@/lib/utils";
import type {
  AdminDashboardData,
  AttendanceCorrectionRequestItem,
  AttendanceVerificationItem,
  DashboardUser,
  EmployeeDashboardData,
  OwnerDashboardData,
  OwnerDashboardTab,
  ProgressItem,
} from "@/types/dashboard";

function toneClass(tone: "default" | "success" | "warning" | "pending") {
  if (tone === "success") return "border-success/15 bg-success/10 text-success";
  if (tone === "warning") return "border-warning/15 bg-warning/10 text-warning";
  if (tone === "pending") return "border-pending/15 bg-pending/10 text-pending";
  return "border-line bg-white text-foreground";
}

function attendanceTone(status: AttendanceStatus | null) {
  if (status === AttendanceStatus.ONTIME) return "success" as const;
  if (status === AttendanceStatus.LATE) return "warning" as const;
  return "pending" as const;
}

function attendanceLabel(status: AttendanceStatus | null) {
  if (!status) return "Belum check-in";
  if (status === AttendanceStatus.ONTIME) return "On time";
  if (status === AttendanceStatus.LATE) return "Terlambat";
  return "Off";
}

function formatAttendanceCheckout(row: OwnerDashboardData["attendanceToday"][number]) {
  if (row.checkOut) {
    return formatTime(row.checkOut);
  }

  if (row.checkIn) {
    return "Belum check-out";
  }

  return "-";
}

function overtimeStatusTone(
  status: AttendanceVerificationItem["overtimeStatus"] | AttendanceCorrectionRequestItem["status"] | null,
) {
  if (status === "APPROVED" || status === "PARTIALLY_APPROVED") return "success" as const;
  if (status === "MISSING_CHECKOUT" || status === "CORRECTION_REQUESTED" || status === "CALCULATED" || status === "PENDING_REVIEW") {
    return "warning" as const;
  }
  if (status === "REJECTED" || status === "AUTO_CLOSED" || status === "CANCELED") return "pending" as const;
  return "default" as const;
}

function formatMinutesAsHours(minutes?: number | null) {
  if (minutes === null || minutes === undefined) {
    return "-";
  }

  return formatHours(minutes / 60);
}

function stopCardStatusTone(status: StopCardStatus) {
  if (status === StopCardStatus.DIBACA) return "pending" as const;
  if (status === StopCardStatus.DITINDAKLANJUTI) return "warning" as const;
  if (status === StopCardStatus.SELESAI) return "success" as const;
  return "default" as const;
}

function stopCardStatusLabel(status: StopCardStatus) {
  if (status === StopCardStatus.DIBACA) return "Dibaca";
  if (status === StopCardStatus.DITINDAKLANJUTI) return "Ditindaklanjuti";
  if (status === StopCardStatus.SELESAI) return "Selesai";
  return "Baru";
}

function CardSection({ children, title, description }: { children: ReactNode; title: string; description?: string }) {
  return (
    <section className="ui-panel p-4 md:p-5">
      <div className="flex flex-col gap-2 border-b border-line/80 pb-4">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="h-8 w-1 rounded-full bg-accent" />
          <h2 className="text-[1.3rem] font-extrabold text-foreground md:text-[1.45rem]">{title}</h2>
        </div>
        {description ? <p className="max-w-4xl text-sm leading-6 text-muted">{description}</p> : null}
      </div>
      <div className="pt-4">{children}</div>
    </section>
  );
}

function TitleStatusChip({
  label,
  tone,
}: {
  label: string;
  tone: "success" | "pending";
}) {
  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.08em] ${
        tone === "success"
          ? "border-success/15 bg-success/10 text-success"
          : "border-pending/15 bg-pending/10 text-pending"
      }`}
    >
      {label}
    </span>
  );
}

function StatCard({ label, value, description, tone = "default" }: { label: string; value: string; description: string; tone?: "default" | "success" | "warning" | "pending" }) {
  const ToneIcon = tone === "success" ? CheckCircle2 : tone === "warning" ? AlertCircle : tone === "pending" ? Clock3 : Sparkles;

  return (
    <article className="ui-card ui-metric-card min-h-[142px] p-3 md:min-h-[150px] md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${toneClass(tone)}`}>{label}</div>
        <span className={`ui-icon-tile flex h-10 w-10 shrink-0 ${toneClass(tone)}`}>
          <ToneIcon aria-hidden="true" size={17} strokeWidth={2} />
        </span>
      </div>
      <p className="mt-3 text-[1.6rem] font-extrabold text-foreground md:text-[1.85rem]">{value}</p>
      <p className="mt-1.5 text-xs leading-5 text-muted md:text-sm md:leading-6">{description}</p>
    </article>
  );
}

function OwnerDailyHero({ data }: { data: OwnerDashboardData }) {
  const attentionCount =
    data.attendanceSummary.late +
    data.attendanceReviewSummary.pendingReviewCount +
    data.attendanceReviewSummary.missingCheckoutCount;

  return (
    <section className="ui-owner-hero overflow-hidden">
      <div className="relative z-10 grid gap-5 p-5 md:p-6 xl:grid-cols-[minmax(0,1fr)_420px] xl:items-end">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[0.68rem] font-bold uppercase tracking-[0.12em] text-[#d7e8ed]">
            <CalendarDays aria-hidden="true" size={14} />
            Ringkasan operasional
          </span>
          <h2 className="mt-4 max-w-2xl text-2xl font-extrabold leading-tight text-white md:text-[2rem]">
            Selamat datang. Fokus hari ini sudah diringkas untuk Anda.
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#c2d7df]">
            Pantau tim, selesaikan item yang perlu keputusan, lalu buka detail hanya saat dibutuhkan.
          </p>
          <a className="button-press mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#8fd1d5] px-5 text-sm font-bold text-[#123443] shadow-[0_10px_20px_rgba(3,24,36,0.25)]" href="#worklist-harian">
            Buka worklist
            <ArrowRight aria-hidden="true" size={17} />
          </a>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <a className="ui-owner-hero-stat" href="/dashboard?tab=addon">
            <span>Perlu tindakan</span>
            <strong>{attentionCount}</strong>
            <small>Lembur, koreksi, dan keterlambatan</small>
          </a>
          <a className="ui-owner-hero-stat" href="#worklist-harian">
            <span>Worklist aktif</span>
            <strong>{data.openProgressCount}</strong>
            <small>{data.completedProgressCount} pekerjaan selesai</small>
          </a>
        </div>
      </div>
    </section>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="ui-surface border-dashed px-5 py-8 text-center">
      <p className="text-lg font-semibold text-foreground">{title}</p>
      <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-muted">{description}</p>
    </div>
  );
}

function toIsoDateValue(value?: Date | string | null) {
  if (!value) {
    return null;
  }

  if (typeof value === "string") {
    return value;
  }

  return value.toISOString();
}

function serializeProgressRows(rows: ProgressItem[]): ManagerProgressItem[] {
  return rows.map((row) => ({
    ...row,
    targetSelesai: toIsoDateValue(row.targetSelesai),
    tanggalMulai: toIsoDateValue(row.tanggalMulai),
    tanggalSelesai: toIsoDateValue(row.tanggalSelesai),
    tanggalRevisi: toIsoDateValue(row.tanggalRevisi),
    revisiDone: toIsoDateValue(row.revisiDone),
    canceledAt: toIsoDateValue(row.canceledAt),
    createdAt: toIsoDateValue(row.createdAt) ?? new Date().toISOString(),
  }));
}

function OwnerDashboardTabField({ value }: { value: OwnerDashboardTab }) {
  return <input name="dashboardTab" type="hidden" value={value} />;
}

function DashboardTabQueryField({ value }: { value: OwnerDashboardTab }) {
  return <input name="tab" type="hidden" value={value} />;
}

function StatusChip({ label, tone }: { label: string; tone: "default" | "success" | "warning" | "pending" }) {
  return <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${toneClass(tone)}`}>{label}</span>;
}

function TableShell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`ui-surface overflow-hidden ${className}`}>
      <div className="overflow-auto">{children}</div>
    </div>
  );
}

function InputField({
  defaultValue,
  label,
  name,
  placeholder,
  readOnly,
  required,
  type = "text",
  value,
}: {
  defaultValue?: string;
  label: string;
  name: string;
  placeholder?: string;
  readOnly?: boolean;
  required?: boolean;
  type?: "text" | "date" | "number" | "time";
  value?: string;
}) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      <input
        className="ui-input placeholder:text-muted/70"
        defaultValue={defaultValue}
        name={name}
        placeholder={placeholder}
        readOnly={readOnly}
        required={required}
        type={type}
        value={value}
      />
    </label>
  );
}

function TextareaField({
  defaultValue,
  label,
  maxLength = 1000,
  name,
  placeholder,
  required,
}: {
  defaultValue?: string;
  label: string;
  maxLength?: number;
  name: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      <textarea
        className="ui-textarea placeholder:text-muted/70"
        defaultValue={defaultValue}
        maxLength={maxLength}
        name={name}
        placeholder={placeholder}
        required={required}
      />
    </label>
  );
}

function SelectField({ defaultValue, label, name, options }: { defaultValue?: string; label: string; name: string; options: DashboardUser[] }) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      <select className="ui-select" defaultValue={defaultValue} name={name} required>
        <option value="">Pilih karyawan</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>{option.name}</option>
        ))}
      </select>
    </label>
  );
}

function MonthSelectField({
  defaultValue,
  label,
  name,
  options,
}: {
  defaultValue?: string;
  label: string;
  name: string;
  options: OwnerDashboardData["simulationMonthOptions"] | OwnerDashboardData["lockedKpiMonthOptions"];
}) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      <select
        className="ui-select"
        defaultValue={defaultValue}
        name={name}
        required
      >
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function JobSelectField({ defaultValue, label = "Pekerjaan" }: { defaultValue?: string; label?: string }) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      <select className="ui-select" defaultValue={defaultValue} name="pekerjaan" required>
        <option value="">Pilih pekerjaan</option>
        {JOB_OPTIONS.map((option) => (
          <option key={option.name} value={option.name}>{option.name}</option>
        ))}
      </select>
    </label>
  );
}

function ActionButton({
  children,
  disabled,
  pendingLabel,
  tone = "dark",
}: {
  children: ReactNode;
  disabled?: boolean;
  pendingLabel?: string;
  tone?: "dark" | "light" | "danger" | "success";
}) {
  const className = tone === "light" ? "ui-button-secondary" : tone === "danger" ? "ui-button-danger" : tone === "success" ? "button-press inline-flex h-11 items-center justify-center rounded-full bg-success px-4 text-sm font-semibold text-white transition hover:opacity-90" : "ui-button-primary";
  return <FormSubmitButton className={`button-press disabled:cursor-not-allowed disabled:opacity-50 ${className}`} disabled={disabled} pendingLabel={pendingLabel}>{children}</FormSubmitButton>;
}

function AttendanceTable({
  rows,
  emptyDescription,
  compact = false,
  maxHeightClass,
  allowPayValueEdit = false,
}: {
  rows: OwnerDashboardData["attendanceToday"] | EmployeeDashboardData["recentAttendance"];
  emptyDescription: string;
  compact?: boolean;
  maxHeightClass?: string;
  allowPayValueEdit?: boolean;
}) {
  if (rows.length === 0) return <EmptyState description={emptyDescription} title="Belum ada data absensi" />;
  const showPayValueColumn = allowPayValueEdit && rows.some((row) => row.payScheme === "DAILY");

  return (
    <TableShell className={maxHeightClass}>
      <table className="min-w-full text-left text-sm">
        <thead className="bg-white/80 text-muted"><tr><th className="px-4 py-2.5 font-semibold">Nama</th><th className="px-4 py-2.5 font-semibold">Status</th><th className="px-4 py-2.5 font-semibold">Check-in</th><th className="px-4 py-2.5 font-semibold">Check-out</th><th className="px-4 py-2.5 font-semibold">Tanggal</th>{showPayValueColumn ? <th className="px-4 py-2.5 font-semibold">Hari dibayar</th> : null}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr className="border-t border-line/70" key={row.id}>
              <td className={`px-4 ${compact ? "py-2" : "py-3"}`}>
                <div>
                  <p className="font-semibold text-foreground">{row.name}</p>
                  <p className="text-xs text-muted">{row.email}</p>
                </div>
              </td>
              <td className="px-4 py-2"><StatusChip label={attendanceLabel(row.status)} tone={attendanceTone(row.status)} /></td>
              <td className="px-4 py-2 text-muted">{compact ? formatTime(row.checkIn) : formatDateTime(row.checkIn)}</td>
              <td className="px-4 py-2 text-muted">{compact ? formatAttendanceCheckout(row) : row.checkOut ? formatDateTime(row.checkOut) : row.checkIn ? "Belum check-out" : "-"}</td>
              <td className="whitespace-nowrap px-4 py-2 text-muted">{formatDate(row.date)}</td>
              {showPayValueColumn ? (
                <td className="px-4 py-2">
                  {row.payScheme === "DAILY" && row.hasAttendanceRecord ? (
                    <form action={updateAttendancePayValueAction} className="flex min-w-[150px] flex-wrap items-center gap-2">
                      <input name="attendanceId" type="hidden" value={row.id} />
                      <input name="dashboardTab" type="hidden" value="daily" />
                      <select
                        className="h-9 rounded-2xl border border-line bg-white px-3 text-xs font-semibold text-foreground"
                        defaultValue={String(row.attendancePayValue ?? 100)}
                        name="attendancePayValue"
                      >
                        <option value="100">1 hari</option>
                        <option value="50">0,5 hari</option>
                        <option value="0">0 hari</option>
                      </select>
                      <FormSubmitButton className="button-press h-9 rounded-full border border-line bg-white px-3 text-xs font-semibold text-foreground transition hover:border-accent/30 hover:text-accent" pendingLabel="...">
                        Simpan
                      </FormSubmitButton>
                    </form>
                  ) : (
                    <span className="text-muted">-</span>
                  )}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </TableShell>
  );
}

function DailyOvertimeMonitoringTable({
  rows,
  teamUsers,
}: {
  rows: OwnerDashboardData["overtimeRows"];
  teamUsers: DashboardUser[];
}) {
  const rowsByUserId = rows.reduce<Map<string, typeof rows>>((map, row) => {
    const nextRows = map.get(row.userId) ?? [];
    nextRows.push(row);
    map.set(row.userId, nextRows);
    return map;
  }, new Map());

  if (teamUsers.length === 0) {
    return (
      <EmptyState
        description="Belum ada karyawan aktif yang bisa ditampilkan."
        title="Belum ada data tim"
      />
    );
  }

  return (
    <>
      <div className="grid gap-3 lg:hidden">
        {teamUsers.map((user) => {
          const userRows = rowsByUserId.get(user.id) ?? [];
          const potentialHours = userRows.reduce((sum, row) => sum + row.potentialOvertimeHours, 0);
          const approvedHours = userRows.reduce((sum, row) => sum + row.overtimeHours, 0);

          return (
            <article className="ui-card overflow-hidden" key={`mobile-${user.id}`}>
              <div className="flex items-start justify-between gap-3 border-b border-line/70 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-foreground">{user.name}</p>
                  <p className="mt-1 break-all text-xs text-muted">{user.email}</p>
                </div>
                <span className="shrink-0 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted">
                  {userRows.length} data
                </span>
              </div>

              {userRows.length === 0 ? (
                <div className="px-4 py-4 text-sm text-muted">Tidak ada lembur pada tanggal ini.</div>
              ) : (
                <div className="divide-y divide-line/70">
                  {userRows.map((row) => (
                    <div className="space-y-3 px-4 py-4" key={`mobile-${row.attendanceId}`}>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-2xl border border-line bg-surface px-3 py-2.5">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Check-in</p>
                          <p className="mt-1 font-semibold text-foreground">{formatTime(row.checkIn)}</p>
                        </div>
                        <div className="rounded-2xl border border-line bg-surface px-3 py-2.5">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Check-out</p>
                          <p className="mt-1 font-semibold text-foreground">{formatTime(row.checkOut)}</p>
                        </div>
                        <div className="rounded-2xl border border-line bg-surface px-3 py-2.5">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Potensi</p>
                          <p className="mt-1 font-semibold text-foreground">{formatHours(row.potentialOvertimeHours)}</p>
                        </div>
                        <div className="rounded-2xl border border-success/15 bg-success/5 px-3 py-2.5">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-success">Disetujui</p>
                          <p className="mt-1 font-semibold text-foreground">{formatHours(row.overtimeHours)}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <StatusChip label={overtimeStatusLabel(row.overtimeStatus)} tone={overtimeStatusTone(row.overtimeStatus)} />
                          {row.overtimeReviewerName ? (
                            <p className="mt-2 break-words text-xs leading-5 text-muted">
                              Oleh {row.overtimeReviewerName}
                              {row.overtimeReviewedAt ? ` - ${formatDateTime(row.overtimeReviewedAt)}` : ""}
                            </p>
                          ) : null}
                        </div>
                        <div className="w-full sm:w-auto sm:min-w-52">
                          <OvertimeMonitoringEditControl row={row} />
                        </div>
                      </div>
                    </div>
                  ))}
                  {userRows.length > 1 ? (
                    <div className="grid grid-cols-2 gap-2 bg-surface/70 px-4 py-3 text-sm">
                      <p className="text-muted">Total potensi <span className="font-semibold text-foreground">{formatHours(potentialHours)}</span></p>
                      <p className="text-right text-muted">Disetujui <span className="font-semibold text-foreground">{formatHours(approvedHours)}</span></p>
                    </div>
                  ) : null}
                </div>
              )}
            </article>
          );
        })}
      </div>

      <div className="ui-surface hidden overflow-x-auto overflow-y-visible pb-3 lg:block">
      <table className="w-full min-w-[1260px] table-fixed text-left text-sm">
        <colgroup>
          <col className="w-[240px]" />
          <col className="w-[120px]" />
          <col className="w-[120px]" />
          <col className="w-[130px]" />
          <col className="w-[130px]" />
          <col className="w-[300px]" />
          <col className="w-[220px]" />
        </colgroup>
        <thead className="bg-white/90 text-muted">
          <tr>
            <th className="sticky left-0 z-10 bg-white/95 px-4 py-3 font-semibold">Nama</th>
            <th className="px-4 py-3 font-semibold">Check-in</th>
            <th className="px-4 py-3 font-semibold">Check-out</th>
            <th className="px-4 py-3 font-semibold">Potensi</th>
            <th className="px-4 py-3 font-semibold">Disetujui</th>
            <th className="px-4 py-3 font-semibold">Status</th>
            <th className="px-4 py-3 font-semibold">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {teamUsers.map((user) => {
            const userRows = rowsByUserId.get(user.id) ?? [];
            const potentialHours = userRows.reduce((sum, row) => sum + row.potentialOvertimeHours, 0);
            const approvedHours = userRows.reduce((sum, row) => sum + row.overtimeHours, 0);

            return (
              <tr className="min-h-[72px] border-t border-line/70 align-top" key={user.id}>
                <td className="sticky left-0 z-10 bg-surface px-4 py-4">
                  <div className="min-w-0">
                    <p className="line-clamp-2 break-words font-semibold leading-5 text-foreground">{user.name}</p>
                    <p className="mt-1 break-all text-xs text-muted">{user.email}</p>
                  </div>
                </td>
                {userRows.length > 0 ? (
                  <>
                    <td className="px-4 py-4 text-muted">
                      <div className="space-y-2">
                        {userRows.map((row) => (
                          <p className="break-words leading-6" key={`${row.attendanceId}-in`}>{formatTime(row.checkIn)}</p>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-muted">
                      <div className="space-y-2">
                        {userRows.map((row) => (
                          <p className="break-words leading-6" key={`${row.attendanceId}-out`}>{formatTime(row.checkOut)}</p>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-muted">
                      <div className="space-y-2">
                        {userRows.map((row) => (
                          <p className="break-words leading-6" key={`${row.attendanceId}-potential`}>{formatHours(row.potentialOvertimeHours)}</p>
                        ))}
                        {userRows.length > 1 ? <p className="break-words font-semibold leading-6 text-foreground">Total {formatHours(potentialHours)}</p> : null}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="space-y-2 font-semibold text-foreground">
                        {userRows.map((row) => (
                          <p className="break-words leading-6" key={`${row.attendanceId}-approved`}>{formatHours(row.overtimeHours)}</p>
                        ))}
                        {userRows.length > 1 ? <p className="break-words leading-6">Total {formatHours(approvedHours)}</p> : null}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="space-y-2">
                        {userRows.map((row) => (
                          <div className="min-w-0 break-words" key={`${row.attendanceId}-status`}>
                            <StatusChip label={overtimeStatusLabel(row.overtimeStatus)} tone={overtimeStatusTone(row.overtimeStatus)} />
                            {row.overtimeReviewerName ? (
                              <p className="mt-2 max-w-full break-words text-xs leading-5 text-muted">
                                Oleh {row.overtimeReviewerName}
                                {row.overtimeReviewedAt ? ` - ${formatDateTime(row.overtimeReviewedAt)}` : ""}
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="space-y-2">
                        {userRows.map((row) => (
                          <OvertimeMonitoringEditControl key={`${row.attendanceId}-edit`} row={row} />
                        ))}
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-4 py-4 text-muted">
                    Tidak Ada Lembur
                    </td>
                    <td className="px-4 py-4 text-muted">-</td>
                    <td className="px-4 py-4 text-muted">-</td>
                    <td className="px-4 py-4 text-muted">-</td>
                    <td className="px-4 py-4 text-muted">-</td>
                    <td className="px-4 py-4 text-muted">-</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </>
  );
}

function OvertimeMonitoringEditControl({
  row,
}: {
  row: OwnerDashboardData["overtimeRows"][number];
}) {
  const potentialMinutes = Math.max(0, Math.round(row.potentialOvertimeHours * 60));
  const canEdit = potentialMinutes > 0 && !row.isPaid;
  const defaultDecision =
    row.overtimeStatus === AttendanceOvertimeStatus.PARTIALLY_APPROVED
        ? "partial"
        : "approve";

  if (!canEdit) {
    return (
      <p className="text-xs leading-5 text-muted">
        {row.isPaid ? "Sudah masuk tanda terima" : "-"}
      </p>
    );
  }

  return (
    <details className="rounded-2xl border border-line bg-white px-3 py-2">
      <summary className="cursor-pointer list-none text-sm font-semibold text-foreground">
        Edit lembur
      </summary>
      <form action={reviewAttendanceOvertimeAction} className="mt-3 grid gap-2">
        <input name="attendanceId" type="hidden" value={row.attendanceId} />
        <input name="requestId" type="hidden" value="" />
        <OwnerDashboardTabField value="daily" />
        <label className="grid gap-1 text-xs font-semibold text-foreground">
          Brand penanggung
          <select
            className="h-10 rounded-2xl border border-line bg-surface px-3 text-xs"
            defaultValue={row.overtimeWorkBrand ?? ""}
            name="overtimeWorkBrand"
            required
          >
            <option value="">Pilih brand</option>
            {BILLING_BRAND_OPTIONS.map((brand) => (
              <option key={brand.value} value={brand.value}>
                {brand.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-foreground">
          Keputusan
          <select className="h-10 rounded-2xl border border-line bg-surface px-3 text-xs" defaultValue={defaultDecision} name="decision">
            <option value="approve">Setujui penuh</option>
            <option value="partial">Koreksi menit</option>
            <option value="reject">Tolak</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-foreground">
          Menit disetujui
          <input
            className="h-10 rounded-2xl border border-line bg-surface px-3 text-xs"
            defaultValue={String(potentialMinutes)}
            min="0"
            name="approvedMinutes"
            type="number"
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-foreground">
          Catatan
          <textarea
            className="min-h-16 rounded-2xl border border-line bg-surface px-3 py-2 text-xs"
            maxLength={2000}
            name="reviewerNote"
            placeholder="Contoh: koreksi ulang menit lembur."
          />
        </label>
        <ActionButton pendingLabel="Menyimpan..." tone="success">Simpan edit</ActionButton>
      </form>
    </details>
  );
}

function MonitoringFilterForm({ data }: { data: OwnerDashboardData }) {
  const exportParams = new URLSearchParams({
    startDate: data.selectedMonitoringStartDate,
    endDate: data.selectedMonitoringEndDate,
  });

  if (data.selectedMonitoringUserId) {
    exportParams.set("userId", data.selectedMonitoringUserId);
  }

  const exportHref = `/api/work-tracking/export?${exportParams.toString()}`;

  return (
    <form
      action="/dashboard"
      className="grid gap-3 rounded-[20px] border border-line bg-surface p-4 lg:grid-cols-[minmax(220px,0.45fr)_1fr_auto] lg:items-end"
    >
      <InputField
        defaultValue={data.selectedMonitoringStartDate}
        label="Tanggal monitoring"
        name="trackingDate"
        type="date"
      />
      <div className="rounded-[18px] border border-line bg-white px-4 py-3 text-sm leading-6 text-muted">
        <p className="font-semibold text-foreground">{data.selectedMonitoringPeriodLabel}</p>
        <p className="mt-1.5">
          Menampilkan semua karyawan aktif pada tanggal terpilih.
        </p>
        {data.selectedMonitoringPeriodError ? (
          <p className="mt-1.5 font-semibold text-warning">{data.selectedMonitoringPeriodError}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-stretch gap-3 sm:items-end xl:justify-end">
        <ActionButton pendingLabel="Memuat..." tone="light">Terapkan filter</ActionButton>
        <Link
          className="button-press inline-flex h-11 items-center justify-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-foreground transition hover:border-accent/30 hover:text-accent"
          href="/dashboard?tab=addon"
        >
          Reset
        </Link>
        <a
          className="button-press inline-flex h-11 items-center justify-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-foreground transition hover:border-accent/30 hover:text-accent"
          href={exportHref}
        >
          Export CSV
        </a>
      </div>
      <DashboardTabQueryField value="addon" />
    </form>
  );
}

function MonthlyKpiTable({ rows, emptyDescription }: { rows: OwnerDashboardData["monthlyKpis"] | AdminDashboardData["monthlyKpis"]; emptyDescription: string }) {
  if (rows.length === 0) return <EmptyState description={emptyDescription} title="Belum ada KPI bulanan" />;
  return (
    <>
      <div className="grid gap-3 md:hidden">
        {rows.map((row) => {
          const score = Math.max(0, Math.min(100, row.totalScore));

          return (
            <article className="ui-card p-4" key={`mobile-${row.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-foreground">{row.name}</p>
                  <p className="mt-1 text-xs text-muted">{formatMonthYear(row.month, row.year)}</p>
                </div>
                <span className={`rounded-full border px-3 py-1 text-sm font-bold ${score >= 80 ? "border-success/15 bg-success/10 text-success" : "border-line bg-surface text-foreground"}`}>
                  {formatScore(row.totalScore)}
                </span>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-line/70">
                <div className="h-full rounded-full bg-accent" style={{ width: `${score}%` }} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-2xl border border-line bg-surface px-3 py-2.5">
                  <p className="text-xs text-muted">Kinerja</p>
                  <p className="mt-1 font-semibold text-foreground">{formatScore(row.scoreKinerja)}</p>
                </div>
                <div className="rounded-2xl border border-line bg-surface px-3 py-2.5">
                  <p className="text-xs text-muted">Disiplin</p>
                  <p className="mt-1 font-semibold text-foreground">{formatScore(row.scoreDisiplin)}</p>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <div className="hidden md:block">
        <TableShell>
          <table className="min-w-full text-left text-sm">
        <thead className="bg-white/80 text-muted"><tr><th className="px-4 py-3 font-semibold">Nama</th><th className="px-4 py-3 font-semibold">Periode</th><th className="px-4 py-3 font-semibold">Kinerja</th><th className="px-4 py-3 font-semibold">Disiplin</th><th className="px-4 py-3 font-semibold">Total</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr className="border-t border-line/70" key={row.id}>
              <td className="px-4 py-3 font-medium text-foreground">{row.name}</td>
              <td className="px-4 py-3 text-muted">{formatMonthYear(row.month, row.year)}</td>
              <td className="px-4 py-3 text-muted">{formatScore(row.scoreKinerja)}</td>
              <td className="px-4 py-3 text-muted">{formatScore(row.scoreDisiplin)}</td>
              <td className="px-4 py-3 font-semibold text-foreground">{formatScore(row.totalScore)}</td>
            </tr>
          ))}
        </tbody>
          </table>
        </TableShell>
      </div>
    </>
  );
}

function OwnerMonthlyKpiStatus({
  monthOptions,
  selectedMonthKey,
  periodLabel,
  isFinal,
  lock,
}: {
  monthOptions: OwnerDashboardData["kpiMonthOptions"];
  selectedMonthKey: string;
  periodLabel: string;
  isFinal: boolean;
  lock: OwnerDashboardData["selectedKpiMonthLock"];
}) {
  return (
    <div className="mb-4 space-y-3 rounded-[20px] border border-line bg-surface px-4 py-4 md:px-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-semibold text-foreground">Periode yang ditampilkan: {periodLabel}</p>
        <TitleStatusChip label={isFinal ? "Final" : "Belum final"} tone={isFinal ? "success" : "pending"} />
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.08fr)_minmax(280px,0.92fr)] lg:items-start">
        <div className="space-y-3">
          <form action="/dashboard" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label className="space-y-2">
              <span className="text-sm font-semibold text-foreground">Pilih periode KPI</span>
              <select className="ui-select" defaultValue={selectedMonthKey} name="kpiMonth">
                {monthOptions.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap items-end gap-3">
              <ActionButton pendingLabel="Memuat..." tone="light">
                Tampilkan periode
              </ActionButton>
            </div>
            <DashboardTabQueryField value="kpi" />
          </form>
          {selectedMonthKey ? (
            <div className="flex flex-wrap items-end gap-3">
              <LockKpiMonthForm disabled={isFinal} kpiMonth={selectedMonthKey} />
            </div>
          ) : null}
        </div>
        <div className="rounded-[20px] border border-line bg-white px-4 py-3.5 text-sm leading-6 text-muted">
          {isFinal && lock ? (
            <>
              <p className="font-semibold text-foreground">KPI periode ini sudah dikunci</p>
              <p className="mt-1.5">
                Dikunci {formatDateTime(lock.lockedAt)} oleh {lock.lockedByName}. Nilai final tidak
                akan berubah otomatis lagi.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-foreground">KPI periode ini masih dinamis</p>
              <p className="mt-1.5">
                Nilai masih bisa berubah mengikuti update absensi, progres, dan sync KPI sampai
                owner menguncinya.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function AttendanceActions({ data }: { data: EmployeeDashboardData }) {
  const hasCheckedIn = Boolean(data.attendanceToday?.checkIn);
  const hasCheckedOut = Boolean(data.attendanceToday?.checkOut);
  const isOff = data.attendanceToday?.status === AttendanceStatus.OFF;

  return (
    <AttendanceConfirmationActions
      checkInText={formatDateTime(data.attendanceToday?.checkIn)}
      checkOutText={formatDateTime(data.attendanceToday?.checkOut)}
      hasCheckedIn={hasCheckedIn}
      hasCheckedOut={hasCheckedOut}
      isOff={isOff}
      scheduleLabel={data.scheduleLabel}
      statusLabel={data.attendanceToday ? attendanceLabel(data.attendanceToday.status) : "Belum ada status"}
      statusTone={data.attendanceToday ? attendanceTone(data.attendanceToday.status) : "pending"}
    />
  );
}

function EmployeeAttendanceV2Panel({ data }: { data: EmployeeDashboardData }) {
  const attendance = data.attendanceToday;

  if (!data.attendanceRuleV2Enabled || !attendance) {
    return (
      <EmptyState
        title="Rule absensi v2 belum aktif"
        description="Status kedatangan, status kepulangan, dan koreksi check-out akan muncul di sini setelah aturan baru diaktifkan."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-[24px] border border-line bg-surface p-5">
          <div className="flex flex-wrap gap-3">
            <StatusChip label={arrivalStatusLabel(attendance.arrivalStatus)} tone={attendance.arrivalStatus === "TERLAMBAT" || attendance.arrivalStatus === "WAKTU_CHECKIN_TIDAK_NORMAL" ? "warning" : "success"} />
            <StatusChip label={departureStatusLabel(attendance.departureStatus)} tone={attendance.departureStatus === "PULANG_LEBIH_AWAL" || attendance.departureStatus === "BELUM_CHECKOUT" ? "warning" : "success"} />
            <StatusChip label={overtimeStatusLabel(attendance.overtimeStatus)} tone={overtimeStatusTone(attendance.overtimeStatus)} />
          </div>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Check-in aktual</dt>
              <dd className="mt-1 text-sm text-foreground">{formatDateTime(attendance.checkIn)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Check-out aktual</dt>
              <dd className="mt-1 text-sm text-foreground">{formatDateTime(attendance.checkOut)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Kandidat lembur pagi</dt>
              <dd className="mt-1 text-sm text-foreground">{formatMinutesAsHours(attendance.overtimeMorningCalculatedMinutes)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Kandidat lembur sore</dt>
              <dd className="mt-1 text-sm text-foreground">{formatMinutesAsHours(attendance.overtimeEveningCalculatedMinutes)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Total kandidat lembur</dt>
              <dd className="mt-1 text-sm text-foreground">{formatMinutesAsHours(attendance.overtimeCalculatedMinutes)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Lembur final tersetujui</dt>
              <dd className="mt-1 text-sm text-foreground">{formatMinutesAsHours(attendance.overtimeApprovedMinutes)}</dd>
            </div>
          </dl>
          {attendance.systemClosedAt && !attendance.checkOut ? (
            <p className="mt-4 rounded-2xl border border-warning/15 bg-warning/10 px-4 py-3 text-sm leading-7 text-warning">
              Absensi hari ini ditandai belum check-out pada {formatDateTime(attendance.systemClosedAt)}. Anda bisa mengajukan koreksi sampai {data.attendanceCorrectionDeadlineLabel} WIB pada hari berikutnya.
            </p>
          ) : null}
        </article>

        <article className="rounded-[24px] border border-line bg-surface p-5">
          <h3 className="text-lg font-semibold text-foreground">Ajukan koreksi check-out</h3>
          <p className="mt-2 text-sm leading-7 text-muted">
            Gunakan form ini jika Anda lupa check-out. Jam yang diajukan harus tetap berada pada tanggal kerja yang sama.
          </p>
          {attendance.canRequestCorrection ? (
            <form action={submitAttendanceCorrectionAction} className="mt-4 grid gap-3">
              <input name="attendanceId" type="hidden" value={attendance.id} />
              <input name="employeeTab" type="hidden" value="overtime" />
              <InputField label="Tanggal absensi" name="attendanceDateDisplay" readOnly type="text" value={formatDate(attendance.date)} />
              <InputField label="Check-in aktual" name="checkInDisplay" readOnly type="text" value={formatTime(attendance.checkIn)} />
              <InputField label="Jam check-out yang diajukan" name="requestedCheckoutTime" required type="time" />
              <TextareaField label="Alasan lupa check-out" name="reason" placeholder="Contoh: pulang langsung ke lokasi project dan lupa menutup absensi." required />
              <TextareaField label="Pekerjaan atau project" name="workDescription" placeholder="Jelaskan project atau pekerjaan yang dikerjakan saat itu." />
              <TextareaField label="Keterangan tambahan" name="additionalNote" placeholder="Tambahkan catatan lain jika diperlukan." />
              <ActionButton pendingLabel="Mengirim...">Kirim koreksi check-out</ActionButton>
            </form>
          ) : (
            <div className="mt-4 rounded-2xl border border-line bg-white px-4 py-4 text-sm leading-7 text-muted">
              Koreksi check-out hanya tersedia jika absensi sudah ditandai belum check-out dan masih berada dalam batas waktu pengajuan.
            </div>
          )}
        </article>
      </div>

      <AttendanceCorrectionHistory rows={data.attendanceCorrections} />
    </div>
  );
}

function AttendanceCorrectionHistory({ rows }: { rows: EmployeeDashboardData["attendanceCorrections"] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="Belum ada riwayat koreksi"
        description="Pengajuan koreksi check-out Anda akan tampil di sini beserta keputusan Owner/PIC."
      />
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {rows.map((row) => (
        <article className="rounded-[24px] border border-line bg-surface p-5" key={row.id}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-lg font-semibold text-foreground">{formatDate(row.attendanceDate)}</p>
              <p className="mt-1 text-sm text-muted">
                Check-in {formatTime(row.checkIn)} • Checkout diajukan {formatTime(row.requestedCheckoutAt)}
              </p>
            </div>
            <StatusChip label={overtimeStatusLabel(row.status)} tone={overtimeStatusTone(row.status)} />
          </div>
          <div className="mt-4 space-y-2 text-sm text-muted">
            <p><span className="font-semibold text-foreground">Alasan:</span> {row.reason}</p>
            {row.workDescription ? <p><span className="font-semibold text-foreground">Project:</span> {row.workDescription}</p> : null}
            {row.additionalNote ? <p><span className="font-semibold text-foreground">Catatan:</span> {row.additionalNote}</p> : null}
            <p><span className="font-semibold text-foreground">Kandidat:</span> {formatMinutesAsHours(row.calculatedMinutes)}</p>
            <p><span className="font-semibold text-foreground">Disetujui:</span> {formatMinutesAsHours(row.approvedMinutes)}</p>
            {row.reviewerNote ? <p><span className="font-semibold text-foreground">Catatan owner/PIC:</span> {row.reviewerNote}</p> : null}
          </div>
        </article>
      ))}
    </div>
  );
}

function AttendanceVerificationQueue({ data }: { data: OwnerDashboardData }) {
  const pendingRows = data.attendanceVerificationRows.filter((row) =>
    row.overtimeStatus === "PENDING_REVIEW" ||
    row.overtimeStatus === "CALCULATED" ||
    row.overtimeStatus === "CORRECTION_REQUESTED" ||
    row.overtimeStatus === "MISSING_CHECKOUT"
  );

  if (pendingRows.length === 0) {
    return (
      <EmptyState
        title="Belum ada antrean verifikasi"
        description="Karyawan akan muncul di sini hanya saat ada kandidat lembur, absensi belum check-out, atau pengajuan koreksi yang masih perlu keputusan."
      />
    );
  }

  const groupedRows = pendingRows.reduce<
    Array<{
      userId: string;
      name: string;
      email: string;
      rows: OwnerDashboardData["attendanceVerificationRows"];
    }>
  >((groups, row) => {
    const existing = groups.find((group) => group.userId === row.userId);

    if (existing) {
      existing.rows.push(row);
      return groups;
    }

    groups.push({
      userId: row.userId,
      name: row.name,
      email: row.email,
      rows: [row],
    });

    return groups;
  }, []);

  return (
    <div className="grid scroll-mt-24 gap-4" id="attendance-verification-queue">
      {groupedRows.map((group, index) => {
        const pendingCount = group.rows.filter((row) =>
          row.overtimeStatus === "PENDING_REVIEW" ||
          row.overtimeStatus === "CALCULATED" ||
          row.overtimeStatus === "CORRECTION_REQUESTED" ||
          row.overtimeStatus === "MISSING_CHECKOUT"
        ).length;
        const totalPotentialMinutes = group.rows.reduce(
          (sum, row) => sum + (row.overtimeCalculatedMinutes ?? 0),
          0,
        );

        return (
          <details
            className="group scroll-mt-24 rounded-[24px] border border-line bg-surface"
            key={group.userId}
            open={index === 0}
          >
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-4 py-4 marker:hidden md:px-5">
              <div>
                <p className="text-lg font-semibold text-foreground">{group.name}</p>
                <p className="mt-1 text-sm text-muted">
                  {group.rows.length} item review • Potensi {formatMinutesAsHours(totalPotentialMinutes)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip
                  label={pendingCount > 0 ? `${pendingCount} menunggu` : "Sudah direview"}
                  tone={pendingCount > 0 ? "warning" : "success"}
                />
                <span className="rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-muted transition group-open:rotate-180">
                  Buka
                </span>
              </div>
            </summary>
            <div className="grid gap-3 border-t border-line/70 p-4 md:p-5">
              {group.rows.map((row) => (
                <AttendanceVerificationCard key={row.attendanceId} row={row} />
              ))}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function AttendanceVerificationCard({ row }: { row: OwnerDashboardData["attendanceVerificationRows"][number] }) {
  const canReview =
    row.overtimeStatus === "PENDING_REVIEW" ||
    row.overtimeStatus === "CALCULATED" ||
    row.overtimeStatus === "CORRECTION_REQUESTED" ||
    row.overtimeStatus === "MISSING_CHECKOUT";
  const canCancel = canReview;
  const suggestedApprovedMinutes = canReview
    ? (row.latestRequest?.requestedMinutes ?? row.overtimeCalculatedMinutes ?? 0)
    : (row.overtimeApprovedMinutes ?? row.overtimeCalculatedMinutes ?? 0);
  const finalApprovedLabel = canReview ? "-" : formatMinutesAsHours(row.overtimeApprovedMinutes);

  return (
    <article className={`rounded-[20px] border border-line bg-white p-4 ${row.overtimeStatus === "CANCELED" ? "opacity-75" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-foreground">{formatDate(row.date)}</p>
          <p className="mt-1 text-sm text-muted">
            Check-in {formatTime(row.checkIn)} • Check-out aktual {formatTime(row.checkOut)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusChip label={arrivalStatusLabel(row.arrivalStatus)} tone={row.arrivalStatus === "TERLAMBAT" || row.arrivalStatus === "WAKTU_CHECKIN_TIDAK_NORMAL" ? "warning" : "success"} />
          <StatusChip label={departureStatusLabel(row.departureStatus)} tone={row.departureStatus === "BELUM_CHECKOUT" || row.departureStatus === "PULANG_LEBIH_AWAL" ? "warning" : "success"} />
          <StatusChip label={overtimeStatusLabel(row.overtimeStatus)} tone={overtimeStatusTone(row.overtimeStatus)} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <span className="rounded-full border border-line bg-surface px-3 py-1 font-semibold text-foreground">
          {row.overtimeWorkBrand ? getBillingBrandLabel(row.overtimeWorkBrand) : "Brand belum diisi"}
        </span>
        {row.overtimeWorkDescription ? (
          <span className="rounded-full border border-line bg-surface px-3 py-1 text-muted">
            {row.overtimeWorkDescription}
          </span>
        ) : null}
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Kandidat pagi</p>
          <p className="mt-1 font-semibold text-foreground">{formatMinutesAsHours(row.overtimeMorningCalculatedMinutes)}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Kandidat sore</p>
          <p className="mt-1 font-semibold text-foreground">{formatMinutesAsHours(row.overtimeEveningCalculatedMinutes)}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Total kandidat</p>
          <p className="mt-1 font-semibold text-foreground">{formatMinutesAsHours(row.overtimeCalculatedMinutes)}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Final approved</p>
          <p className="mt-1 font-semibold text-foreground">{finalApprovedLabel}</p>
        </div>
      </div>
      {row.latestRequest ? (
        <div className="mt-4 rounded-2xl border border-line bg-surface px-4 py-4 text-sm leading-7 text-muted">
          <p className="font-semibold text-foreground">Pengajuan koreksi check-out</p>
          <p className="mt-2">Checkout diajukan: {formatDateTime(row.latestRequest.requestedCheckoutAt)}</p>
          <p>Alasan: {row.latestRequest.reason}</p>
          {row.latestRequest.workDescription ? <p>Project: {row.latestRequest.workDescription}</p> : null}
          {row.latestRequest.additionalNote ? <p>Catatan: {row.latestRequest.additionalNote}</p> : null}
        </div>
      ) : null}
      {row.overtimeStatus === "CANCELED" ? (
        <div className="mt-4 rounded-2xl border border-danger/15 bg-danger/5 px-4 py-3 text-sm leading-6 text-muted">
          <p className="font-semibold text-danger">Data lembur dibatalkan</p>
          <p>Dibatalkan {row.overtimeCanceledAt ? formatDateTime(row.overtimeCanceledAt) : "-"}</p>
          <p>Alasan: {getCancellationReasonLabel(row.overtimeCancellationReason)}</p>
          <p className="whitespace-pre-wrap break-words">Keterangan: {row.overtimeCancellationNote ?? "-"}</p>
        </div>
      ) : null}
      {canReview ? (
        <div className="mt-4 space-y-3">
          <form action={reviewAttendanceOvertimeAction} className="grid gap-3 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,0.7fr)_minmax(0,1.2fr)_auto] lg:items-end">
            <input name="attendanceId" type="hidden" value={row.attendanceId} />
            <input name="requestId" type="hidden" value={row.latestRequest?.id ?? ""} />
            <OwnerDashboardTabField value="addon" />
            <label className="space-y-2">
              <span className="text-sm font-semibold text-foreground">Keputusan</span>
              <select className="ui-select" defaultValue="approve" name="decision">
                <option value="approve">Setujui penuh</option>
                <option value="partial">Koreksi jam lembur</option>
                <option value="reject">Tolak</option>
              </select>
            </label>
            {row.latestRequest ? (
              <InputField defaultValue={row.administrativeCheckOutAt ? formatTime(row.administrativeCheckOutAt) : ""} label="Jam check-out disetujui" name="approvedCheckoutTime" type="time" />
            ) : null}
            <InputField defaultValue={String(suggestedApprovedMinutes)} label="Menit disetujui" name="approvedMinutes" type="number" />
            <TextareaField label="Catatan keputusan" name="reviewerNote" placeholder="Tambahkan alasan jika perlu menyetujui sebagian atau menolak." />
            <ActionButton pendingLabel="Menyimpan..." tone="success">Simpan keputusan</ActionButton>
          </form>
          {canCancel ? (
            <details className="rounded-2xl border border-danger/15 bg-danger/5 px-4 py-3">
              <summary className="cursor-pointer text-sm font-semibold text-danger">Batalkan Data</summary>
              <form action={cancelAttendanceOvertimeAction} className="mt-3 grid gap-3 md:grid-cols-2">
                <input name="attendanceId" type="hidden" value={row.attendanceId} />
                <OwnerDashboardTabField value="addon" />
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-foreground">Alasan Pembatalan</span>
                  <select className="ui-select" name="cancellationReason" required>
                    <option value="">Pilih alasan</option>
                    {CANCELLATION_REASON_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <InputField label="ID Data Asli jika Data Ganda (opsional)" name="duplicateOfAttendanceId" />
                <label className="space-y-2 md:col-span-2">
                  <span className="text-sm font-semibold text-foreground">Keterangan Pembatalan</span>
                  <textarea className="ui-textarea min-h-24" maxLength={2000} name="cancellationNote" required />
                </label>
                <div className="md:col-span-2">
                  <ActionButton pendingLabel="Membatalkan..." tone="light">Ya, Batalkan Data</ActionButton>
                </div>
              </form>
            </details>
          ) : null}
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-success/15 bg-success/5 px-4 py-3 text-sm leading-6 text-muted">
          <p className="font-semibold text-foreground">Keputusan sudah tersimpan</p>
          <p className="mt-1">
            Form keputusan disembunyikan agar antrean tetap ringkas. Final approved:{" "}
            <span className="font-semibold text-foreground">{formatMinutesAsHours(row.overtimeApprovedMinutes)}</span>
          </p>
        </div>
      )}
    </article>
  );
}

function CreateProgressForm({
  teamUsers,
  dashboardTab = "daily",
}: {
  teamUsers: DashboardUser[];
  dashboardTab?: OwnerDashboardTab;
}) {
  return (
    <form action={createProgressAction} className="grid gap-3 rounded-[20px] border border-line bg-surface p-4 xl:grid-cols-4">
      <OwnerDashboardTabField value={dashboardTab} />
      <JobSelectField />
      <SelectField label="Nama karyawan" name="userId" options={teamUsers} />
      <InputField label="Tanggal mulai" name="tanggalMulai" required type="date" />
      <InputField label="Target selesai" name="targetSelesai" required type="date" />
      <div className="xl:col-span-4">
        <TextareaField label="Detail pekerjaan" name="detail" placeholder="Tulis detail singkat, brief, atau catatan khusus pekerjaan ini." />
      </div>
      <div className="xl:col-span-4"><ActionButton pendingLabel="Menambahkan...">Tambah progres</ActionButton></div>
    </form>
  );
}

function EmployeeProgressList({ rows }: { rows: ProgressItem[] }) {
  if (rows.length === 0) return <EmptyState description="Saat admin menambahkan pekerjaan untuk Anda, daftar tugas aktif akan muncul di sini." title="Belum ada tugas aktif" />;
  return (
    <div className="grid gap-4">
      {rows.map((row) => (
        <article className="rounded-[24px] border border-line bg-surface p-5" key={row.id}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-lg font-semibold text-foreground">{row.pekerjaan}</p><p className="mt-1 text-sm text-muted">Target {formatDate(row.targetSelesai)} • Mulai {formatDate(row.tanggalMulai)}</p>{row.detail ? <p className="mt-3 rounded-2xl border border-line bg-white px-4 py-3 text-sm leading-7 text-muted">{row.detail}</p> : null}</div>
            <StatusChip label={row.isDone ? "Done" : "Ongoing"} tone={row.isDone ? "success" : "pending"} />
          </div>
          <form action={updateEmployeeProgressAction} className="mt-5 grid gap-4 md:grid-cols-2">
            <input name="progressId" type="hidden" value={row.id} />
            <input name="employeeTab" type="hidden" value="progress" />
            <InputField defaultValue={formatDateInput(row.tanggalSelesai)} label="Tanggal selesai" name="tanggalSelesai" type="date" />
            <InputField defaultValue={formatDateInput(row.revisiDone)} label="Revisi done" name="revisiDone" type="date" />
            <div className="md:col-span-2"><ActionButton pendingLabel="Menyimpan...">Simpan update saya</ActionButton></div>
          </form>
        </article>
      ))}
    </div>
  );
}

function EmployeeProgressTodaySummary({ rows }: { rows: ProgressItem[] }) {
  const today = startOfDay();
  const doneCount = rows.filter((row) => row.isDone).length;
  const ongoingCount = rows.filter((row) => {
    if (row.isDone) {
      return false;
    }

    return row.tanggalMulai ? startOfDay(row.tanggalMulai).getTime() <= today.getTime() : true;
  }).length;
  const upcomingCount = rows.filter((row) => {
    if (row.isDone || !row.tanggalMulai) {
      return false;
    }

    return startOfDay(row.tanggalMulai).getTime() > today.getTime();
  }).length;

  return (
    <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
      <div className="grid grid-cols-3 gap-3">
        <StatCard description="Progress aktif yang sudah ditandai selesai." label="Selesai" tone="success" value={String(doneCount)} />
        <StatCard description="Progress aktif yang sedang berjalan." label="Berjalan" tone="pending" value={String(ongoingCount)} />
        <StatCard description="Progress aktif dengan tanggal mulai setelah hari ini." label="Belum" value={String(upcomingCount)} />
      </div>
      <Link
        className="button-press ui-button-primary inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold"
        href="/dashboard?employeeTab=progress"
      >
        Lihat Progress Kerja
      </Link>
    </div>
  );
}

function EmployeeEarningSummary({ data }: { data: EmployeeDashboardData }) {
  const summary = data.earningSummary;

  if (!summary) {
    return (
      <EmptyState
        title="Skema pengupahan belum tersedia"
        description="Skema pengupahan akan tampil setelah owner mengatur histori kompensasi akun Anda."
      />
    );
  }

  const isDaily = summary.payScheme === "DAILY";

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <StatCard
        description={isDaily ? "Perhitungan memakai jumlah hari dibayar." : "Perhitungan memakai gaji pokok bulanan."}
        label="Skema"
        value={isDaily ? "Harian" : "Bulanan"}
      />
      <StatCard
        description={isDaily ? `${summary.paidDays} hari dibayar bulan ini.` : "Nominal gaji pokok bulan berjalan."}
        label={isDaily ? "Tarif Harian" : "Gaji Pokok"}
        value={formatCurrency(isDaily ? summary.dailyRate : summary.monthlySalary)}
      />
      <StatCard
        description="Termasuk lembur dan Add On selama bulan berjalan."
        label="Total Penghasilan Bulanan"
        tone="success"
        value={formatCurrency(summary.totalEarning)}
      />
      <article className="ui-card p-4 md:p-5 md:col-span-2 xl:col-span-3">
        <div className="grid gap-2 text-sm">
          <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
            <span className="text-muted">{isDaily ? "Upah kehadiran" : "Gaji pokok"}</span>
            <span className="font-semibold text-foreground">{formatCurrency(summary.basePay)}</span>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
            <span className="text-muted">Total Uang Lembur Bulan Ini</span>
            <span className="font-semibold text-foreground">{formatCurrency(summary.overtimeAmount)}</span>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
            <span className="text-muted">Total Pekerjaan Add On Bulan Ini</span>
            <span className="font-semibold text-foreground">{formatCurrency(summary.addonAmount)}</span>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
            <span className="text-muted">Total Penghasilan</span>
            <span className="font-semibold text-foreground">{formatCurrency(summary.totalEarning)}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted">Total Reimbursement Bulan Ini</span>
            <span className="font-semibold text-foreground">{formatCurrency(summary.reimbursementAmount)}</span>
          </div>
          <p className="pt-2 text-xs leading-5 text-muted md:col-span-2 xl:col-span-3">
            Uang Lembur, Pekerjaan Add On, dan Reimbursement sudah diterima per minggu.
          </p>
        </div>
      </article>
    </div>
  );
}

function CompletedProgressRecap({
  rows,
  emptyDescription,
  allowDelete = false,
}: {
  rows: ProgressItem[];
  emptyDescription: string;
  allowDelete?: boolean;
}) {
  if (rows.length === 0) return <EmptyState description={emptyDescription} title="Belum ada pekerjaan yang closing" />;

  if (allowDelete) {
    return (
      <CompletedProgressRecapClient
        emptyDescription={emptyDescription}
        rows={rows.map((row) => ({
          id: row.id,
          pekerjaan: row.pekerjaan,
          detail: row.detail,
          name: row.name,
          tanggalMulai: toIsoDateValue(row.tanggalMulai),
          tanggalSelesai: toIsoDateValue(row.tanggalSelesai),
          revisiDone: toIsoDateValue(row.revisiDone),
        }))}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => (
          <article className="rounded-[24px] border border-line bg-surface p-5" key={row.id}>
            <div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-foreground">{row.pekerjaan}</p><p className="mt-1 text-sm text-muted">{row.name}</p></div><StatusChip label="Closed" tone="success" /></div>
            {row.detail ? <p className="mt-4 rounded-2xl border border-line bg-white px-4 py-3 text-sm leading-7 text-muted">{row.detail}</p> : null}
            <div className="mt-4 space-y-2 text-sm text-muted"><p>Mulai: {formatDate(row.tanggalMulai)}</p><p>Selesai: {formatDate(row.tanggalSelesai)}</p><p>Revisi done: {formatDate(row.revisiDone)}</p></div>
          </article>
        ))}
      </div>
    </div>
  );
}

function SyncKpiCard({ dashboardTab = "daily" }: { dashboardTab?: OwnerDashboardTab }) {
  return (
    <article className="rounded-[20px] border border-line bg-surface p-4">
      <div className="inline-flex rounded-full border border-accent/15 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">KPI Sync</div>
      <p className="mt-4 text-lg font-semibold text-foreground">Sinkron KPI bulan berjalan</p>
      <p className="mt-2 text-sm leading-7 text-muted">Jalankan ulang perhitungan KPI untuk seluruh user bila Anda baru mengubah banyak data progres atau absensi sekaligus.</p>
      <form action={syncCurrentMonthKpiAction} className="mt-5">
        <OwnerDashboardTabField value={dashboardTab} />
        <ActionButton pendingLabel="Menyinkronkan...">Sinkron sekarang</ActionButton>
      </form>
    </article>
  );
}

function FinanceForm({
  data,
  dashboardTab = "daily",
}: {
  data: OwnerDashboardData;
  dashboardTab?: OwnerDashboardTab;
}) {
  return (
    <form action={saveFinanceAction} className="grid gap-3 rounded-[20px] border border-line bg-surface p-4 xl:grid-cols-[minmax(0,0.75fr)_minmax(0,1fr)_auto]">
      <OwnerDashboardTabField value={dashboardTab} />
      <InputField defaultValue={String(data.activeFinanceYear)} label="Tahun" name="year" required type="number" />
      <InputField defaultValue={data.finance ? String(data.finance.netProfit) : "0"} label="Net profit" name="netProfit" required type="number" />
      <div className="flex items-end"><ActionButton pendingLabel="Menyimpan..." >Simpan finance</ActionButton></div>
    </form>
  );
}

function LockedKpiValuesPanel({ data }: { data: OwnerDashboardData }) {
  if (data.lockedKpiMonthOptions.length === 0) {
    return (
      <EmptyState
        title="Belum ada KPI final yang bisa dilihat"
        description="Setelah owner mengunci KPI dari tab KPI dashboard ini, nilai final tiap karyawan akan tampil di sini."
      />
    );
  }

  return (
    <div className="space-y-4">
      <form
        action="/dashboard"
        className="grid gap-3 rounded-[24px] border border-line bg-surface p-4 md:p-5 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.9fr)] xl:items-end"
      >
        <div className="min-w-0">
          <MonthSelectField
            defaultValue={data.selectedLockedKpiMonth?.key}
            label="Periode KPI final"
            name="lockedMonth"
            options={data.lockedKpiMonthOptions}
          />
        </div>
        <div className="min-w-0 rounded-[20px] border border-line bg-white px-4 py-3.5 text-sm leading-6 text-muted">
          {data.selectedLockedKpiMonth ? (
            <>
              <p className="font-semibold text-foreground">{data.selectedLockedKpiMonth.label}</p>
              <p className="mt-1.5">
                Dikunci {formatDateTime(data.selectedLockedKpiMonth.lockedAt)} oleh{" "}
                {data.selectedLockedKpiMonth.lockedByName}.
              </p>
            </>
          ) : (
            <p>Pilih periode KPI yang sudah dikunci untuk melihat nilai finalnya.</p>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3 xl:col-span-2">
          <ActionButton pendingLabel="Memuat..." tone="light">Tampilkan KPI final</ActionButton>
          {data.selectedLockedKpiMonth ? (
            <a
              className="button-press inline-flex h-11 items-center justify-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-foreground transition hover:border-accent/30 hover:text-accent"
              href={`/api/kpi-locks/export?monthKey=${encodeURIComponent(data.selectedLockedKpiMonth.key)}`}
            >
              Download CSV final
            </a>
          ) : null}
        </div>
        <DashboardTabQueryField value="kpi" />
      </form>
      <MonthlyKpiTable
        rows={data.selectedLockedMonthlyKpis}
        emptyDescription="Belum ada nilai KPI final yang tersimpan untuk periode terkunci ini."
      />
    </div>
  );
}

function KpiMoneySimulationPanel({ data }: { data: OwnerDashboardData }) {
  if (data.simulationMonthOptions.length === 0) {
    return (
      <EmptyState
        title="Belum ada data KPI untuk simulasi uang"
        description="Setelah KPI bulanan mulai tersimpan, owner bisa membuat simulasi distribusi uang per karyawan dari rentang bulan yang dipilih."
      />
    );
  }

  return (
    <div className="space-y-4">
      <form
        action="/dashboard"
        className="grid gap-3 rounded-[24px] border border-line bg-surface p-4 md:p-5 xl:grid-cols-[minmax(0,0.88fr)_minmax(0,0.88fr)_minmax(0,1fr)_minmax(280px,1fr)_auto] xl:items-end"
      >
        <MonthSelectField
          defaultValue={data.simulationStartMonthKey}
          label="Bulan awal"
          name="simStart"
          options={data.simulationMonthOptions}
        />
        <MonthSelectField
          defaultValue={data.simulationEndMonthKey}
          label="Bulan akhir"
          name="simEnd"
          options={data.simulationMonthOptions}
        />
        <InputField
          defaultValue={String(data.simulationAmount)}
          label="Total dana simulasi"
          name="simAmount"
          type="number"
        />
        <div className="rounded-[20px] border border-line bg-white px-4 py-3.5 text-sm leading-6 text-muted">
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-semibold text-foreground">{data.simulationPeriodLabel}</p>
            <TitleStatusChip
              label={data.simulationIsFullyLocked ? "Final" : "Dinamis"}
              tone={data.simulationIsFullyLocked ? "success" : "pending"}
            />
          </div>
          <p className="mt-1.5">
            Simulasi memakai rata-rata KPI bulanan pada rentang terpilih. KPI di bawah 70 tidak
            menerima pembagian.
          </p>
        </div>
        <div className="flex items-end">
          <ActionButton pendingLabel="Menghitung..." tone="light">Hitung simulasi uang</ActionButton>
        </div>
        <DashboardTabQueryField value="kpi" />
      </form>
      {data.simulationRows.length === 0 ? (
        <EmptyState
          title="Belum ada hasil simulasi"
          description="Pilih rentang bulan dan nominal dana simulasi untuk melihat pembagian uang per karyawan."
        />
      ) : (
        <TableShell>
          <table className="min-w-full text-left text-sm">
            <thead className="bg-white/80 text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Nama</th>
                <th className="px-4 py-3 font-semibold">Rata-rata KPI</th>
                <th className="px-4 py-3 font-semibold">Bulan terpakai</th>
                <th className="px-4 py-3 font-semibold">Simulasi uang</th>
              </tr>
            </thead>
            <tbody>
              {data.simulationRows.map((row) => (
                <tr className="border-t border-line/70" key={row.userId}>
                  <td className="px-4 py-3 font-medium text-foreground">{row.name}</td>
                  <td className="px-4 py-3 text-muted">{formatScore(row.averageScore)}</td>
                  <td className="px-4 py-3 text-muted">{row.monthsCount}</td>
                  <td className="px-4 py-3 font-semibold text-foreground">{formatCurrency(row.bonus)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}
    </div>
  );
}

function LockedKpiStatusCard({ rows }: { rows: OwnerDashboardData["lockedKpiMonths"] }) {
  if (rows.length === 0) {
    return (
      <article className="rounded-[24px] border border-line bg-surface p-5">
        <div className="inline-flex rounded-full border border-pending/15 bg-pending/10 px-3 py-1 text-xs font-semibold text-pending">
          Belum ada lock KPI
        </div>
        <p className="mt-4 text-lg font-semibold text-foreground">Periode KPI final belum ada</p>
        <p className="mt-2 text-sm leading-7 text-muted">
          Setelah owner mengunci KPI dari tab KPI dashboard ini, periode final akan muncul di sini agar
          mudah dipantau dari dashboard.
        </p>
      </article>
    );
  }

  return (
    <article className="rounded-[24px] border border-line bg-surface p-5">
      <div className="inline-flex rounded-full border border-success/15 bg-success/10 px-3 py-1 text-xs font-semibold text-success">
        KPI terkunci
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {rows.map((row) => (
          <div key={row.key} className="rounded-[20px] border border-line bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-foreground">{row.label}</p>
              <span className="inline-flex rounded-full border border-success/15 bg-success/10 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-success">
                Final
              </span>
            </div>
            <p className="mt-2 text-xs leading-6 text-muted">
              Dikunci {formatDateTime(row.lockedAt)} oleh {row.lockedByName}
            </p>
          </div>
        ))}
      </div>
    </article>
  );
}

function EmployeeSummary({ data }: { data: EmployeeDashboardData }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[0.46fr_0.54fr]">
      <article className="rounded-[24px] border border-line bg-surface p-5">
        <div className="inline-flex rounded-full border border-accent/15 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">Penjelasan KPI</div>
        <p className="mt-4 text-sm leading-8 text-muted">{data.narrative}</p>
        <div className="mt-5 rounded-[20px] border border-line bg-white px-4 py-4 text-sm leading-7 text-muted">KPI bulanan memakai bobot 90 persen kinerja berbobot pekerjaan dan 10 persen disiplin. KPI tahunan dihitung dari total KPI bulanan dalam satu tahun dibagi 12.</div>
      </article>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard description="Ringkasan KPI untuk periode bulan berjalan." label="KPI bulanan" tone={(data.monthlyKpi?.totalScore ?? 0) >= 80 ? "success" : "default"} value={data.monthlyKpi ? formatScore(data.monthlyKpi.totalScore) : "-"} />
        <StatCard description="Rata-rata tahunan yang dipakai untuk evaluasi bonus." label="KPI tahunan" tone={(data.yearlyKpi?.avgScore ?? 0) >= 80 ? "success" : "default"} value={data.yearlyKpi ? formatScore(data.yearlyKpi.avgScore) : "-"} />
      </div>
    </div>
  );
}

function EmployeeOvertimePanel({ data }: { data: EmployeeDashboardData }) {
  return (
    <div className="grid gap-4">
      <article className="rounded-[22px] border border-line bg-surface p-4 md:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex rounded-full border border-accent/15 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
              Lembur {data.overtimeMonthLabel}
            </div>
            <p className="mt-3 text-3xl font-semibold text-foreground">{formatHours(data.overtimeMonthlyTotalHours)}</p>
          </div>
          <p className="max-w-xl text-sm leading-7 text-muted">
            Total hanya menghitung lembur yang sudah disetujui Owner/PIC. Potensi lembur tetap
            menunggu review sebelum masuk rekap.
          </p>
        </div>
      </article>

      <article className="rounded-[22px] border border-line bg-surface p-4 md:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-lg font-semibold text-foreground">Riwayat lembur bulan berjalan</p>
            <p className="mt-1.5 text-sm leading-7 text-muted">
              Ringkasan per tanggal, dibuat lebih padat agar nyaman dibaca dari HP.
            </p>
          </div>
          <StatusChip
            label={`${data.overtimeRows.length} item`}
            tone={data.overtimeRows.length > 0 ? "pending" : "default"}
          />
        </div>
        <div className="mt-4">
          <EmployeeOvertimeCards rows={data.overtimeRows} />
        </div>
      </article>
    </div>
  );
}

function EmployeeOvertimeCards({ rows }: { rows: EmployeeDashboardData["overtimeRows"] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="Belum ada jam lembur"
        description="Belum ada potensi atau approval lembur pada bulan ini."
      />
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {rows.map((row) => (
        <article className="rounded-[20px] border border-line bg-white p-4" key={row.attendanceId}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-foreground">{formatDate(row.date)}</p>
              <p className="mt-1 text-sm text-muted">
                {formatTime(row.checkIn)} - {formatTime(row.checkOut)}
              </p>
            </div>
            <StatusChip label={overtimeStatusLabel(row.overtimeStatus)} tone={overtimeStatusTone(row.overtimeStatus)} />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-line bg-surface px-3 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Potensi</p>
              <p className="mt-1 font-semibold text-foreground">{formatHours(row.potentialOvertimeHours)}</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface px-3 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Disetujui</p>
              <p className="mt-1 font-semibold text-foreground">{formatHours(row.overtimeHours)}</p>
            </div>
          </div>

          <div className="mt-3 rounded-2xl border border-line bg-surface px-3 py-3 text-sm leading-6 text-muted">
            <div className="flex items-center justify-between gap-3">
              <span>Total bulan ini</span>
              <span className="font-semibold text-foreground">{formatHours(row.monthTotalHours)}</span>
            </div>
            {row.overtimeReviewerName ? (
              <p className="mt-2 text-xs leading-5">
                Direview oleh {row.overtimeReviewerName}
                {row.overtimeReviewedAt ? ` • ${formatDateTime(row.overtimeReviewedAt)}` : ""}
              </p>
            ) : (
              <p className="mt-2 text-xs leading-5">Menunggu review Owner/PIC.</p>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

function EmployeeOvertimeAttentionBanner({ data }: { data: EmployeeDashboardData }) {
  const hasPendingOvertime = data.overtimeRows.some((row) =>
    row.overtimeStatus === "PENDING_REVIEW" ||
    row.overtimeStatus === "CALCULATED" ||
    row.overtimeStatus === "CORRECTION_REQUESTED" ||
    row.overtimeStatus === "MISSING_CHECKOUT"
  );
  const hasCorrectionAttention = data.attendanceCorrections.some((row) =>
    row.status === "PENDING_REVIEW" || row.status === "REJECTED"
  );

  if (!hasPendingOvertime && !hasCorrectionAttention) {
    return null;
  }

  const message = hasPendingOvertime
    ? "Ada status lembur yang perlu Anda lihat."
    : "Ada koreksi check-out yang perlu Anda cek.";

  return (
    <section className="rounded-[22px] border border-warning/15 bg-warning/10 px-4 py-3 text-sm text-warning">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-semibold">{message}</p>
        <Link
          className="button-press inline-flex h-10 items-center justify-center rounded-full border border-warning/20 bg-white px-4 text-sm font-semibold text-warning"
          href="/dashboard?employeeTab=overtime"
        >
          Lihat Lembur
        </Link>
      </div>
    </section>
  );
}

function OwnerWorkTrackingPanel({ data }: { data: OwnerDashboardData }) {
  const paymentParams = new URLSearchParams({
    preset: data.monitoringPeriodPreset,
    start: data.selectedMonitoringStartDate,
    end: data.selectedMonitoringEndDate,
  });

  if (data.selectedMonitoringUserId) {
    paymentParams.set("employee", data.selectedMonitoringUserId);
  }

  return (
    <div className="space-y-3">
      <MonitoringFilterForm data={data} />
      <article className="rounded-[24px] border border-line bg-surface p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-lg font-semibold text-foreground">Monitoring jam lembur</p>
            <p className="mt-1.5 text-sm leading-6 text-muted">
              Menampilkan potensi lembur, lembur disetujui, status approval, dan semua karyawan
              aktif pada tanggal yang sedang dipilih.
            </p>
          </div>
          <div className="rounded-full border border-success/15 bg-success/10 px-3 py-1 text-xs font-semibold text-success">
            {data.selectedMonitoringTotalLabel} {formatHours(data.overtimeMonthlyTotalHours)}
          </div>
          <Link
            className="button-press inline-flex h-10 items-center justify-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-foreground transition hover:border-accent/30 hover:text-accent"
            href={`/payments?${paymentParams.toString()}`}
          >
            Buka Pembayaran Mingguan
          </Link>
        </div>
        <div className="mt-3.5">
          <DailyOvertimeMonitoringTable rows={data.overtimeRows} teamUsers={data.teamUsers} />
        </div>
      </article>
    </div>
  );
}

function LegacyAddonRedirectNotice() {
  return (
    <article className="rounded-[24px] border border-line bg-surface p-5">
      <div className="inline-flex rounded-full border border-accent/15 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
        Add On baru dipindahkan
      </div>
      <p className="mt-4 text-lg font-semibold text-foreground">Gunakan tab Reimburst & Add On</p>
      <p className="mt-2 text-sm leading-7 text-muted">
        Input Add On baru tidak lagi dibuat dari dashboard lama. Semua pengajuan Reimburst dan
        Pekerjaan Add On sekarang dikirim lewat halaman terpisah agar tidak tercampur dengan
        monitoring lembur maupun slip gaji.
      </p>
      <div className="mt-5">
        <Link className="ui-button-secondary button-press" href="/reimburst-addon">
          Buka Reimburst & Add On
        </Link>
      </div>
    </article>
  );
}

function EmployeeStopCardForm() {
  return (
    <form action={submitStopCardAction} className="grid gap-4 rounded-[24px] border border-line bg-surface p-5">
      <div className="inline-flex w-fit rounded-full border border-accent/15 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
        Kirim anonim ke owner
      </div>
      <InputField
        label="Judul STOP CARD"
        name="title"
        placeholder="Contoh: Ada situasi komunikasi yang bikin tidak nyaman"
        required
      />
      <TextareaField
        label="Isi STOP CARD"
        maxLength={3000}
        name="content"
        placeholder="Tulis kejadian, konteks, dan hal yang menurut Anda perlu diketahui owner. Identitas pengirim tidak akan ditampilkan di dashboard owner."
      />
      <div className="rounded-[20px] border border-line bg-white px-4 py-4 text-sm leading-7 text-muted">
        STOP CARD dipakai untuk membantu owner memahami situasi di kantor secara lebih jujur.
        Isi laporan akan tampil anonim di dashboard owner.
      </div>
      <div>
        <ActionButton pendingLabel="Mengirim...">Kirim STOP CARD</ActionButton>
      </div>
    </form>
  );
}

function EmployeeStopCardHistory({ rows }: { rows: EmployeeDashboardData["stopCards"] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="Belum ada STOP CARD"
        description="Setelah Anda mengirim STOP CARD, riwayat pribadi dan status tindak lanjutnya akan tampil di sini."
      />
    );
  }

  return (
    <div className="grid gap-4">
      {rows.map((row) => (
        <article className="rounded-[24px] border border-line bg-surface p-5" key={row.id}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-lg font-semibold text-foreground">{row.title}</p>
            <StatusChip label={stopCardStatusLabel(row.status)} tone={stopCardStatusTone(row.status)} />
          </div>
          <p className="mt-4 rounded-2xl border border-line bg-white px-4 py-4 text-sm leading-7 text-muted">
            {row.content}
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted">
            <span>Dikirim {formatDateTime(row.createdAt)}</span>
            <span>Update status {formatDateTime(row.updatedAt)}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

function OwnerStopCardList({ rows }: { rows: OwnerDashboardData["stopCards"] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="Belum ada STOP CARD masuk"
        description="Saat karyawan mulai mengirim STOP CARD, owner akan melihat isi laporan di sini tanpa identitas pengirim."
      />
    );
  }

  return (
    <div className="grid gap-4">
      {rows.map((row) => (
        <article className="rounded-[24px] border border-line bg-surface p-5" key={row.id}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-2">
              <div className="inline-flex rounded-full border border-accent/15 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
                Pengirim anonim
              </div>
              <p className="text-lg font-semibold text-foreground">{row.title}</p>
            </div>
            <StatusChip label={stopCardStatusLabel(row.status)} tone={stopCardStatusTone(row.status)} />
          </div>
          <p className="mt-4 rounded-2xl border border-line bg-white px-4 py-4 text-sm leading-7 text-muted">
            {row.content}
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted">
            <span>Masuk {formatDateTime(row.createdAt)}</span>
            <span>Status terakhir {formatDateTime(row.updatedAt)}</span>
          </div>
          <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <form action={updateStopCardStatusAction} className="flex flex-col gap-3 md:flex-row md:items-end">
              <input name="stopCardId" type="hidden" value={row.id} />
              <OwnerDashboardTabField value="daily" />
              <label className="space-y-2 md:min-w-[240px]">
                <span className="text-sm font-semibold text-foreground">Status owner</span>
                <select
                  className="h-11 w-full rounded-2xl border border-line bg-white px-4 text-sm text-foreground"
                  defaultValue={row.status}
                  name="status"
                  required
                >
                  <option value={StopCardStatus.BARU}>Baru</option>
                  <option value={StopCardStatus.DIBACA}>Dibaca</option>
                  <option value={StopCardStatus.DITINDAKLANJUTI}>Ditindaklanjuti</option>
                  <option value={StopCardStatus.SELESAI}>Selesai</option>
                </select>
              </label>
              <div className="flex flex-wrap gap-3">
                <ActionButton pendingLabel="Menyimpan..." tone="light">Simpan status</ActionButton>
              </div>
            </form>
            {row.status === StopCardStatus.SELESAI ? (
              <OwnerStopCardHideForm stopCardId={row.id} />
            ) : null}
          </div>
        </article>
      ))}
    </div>
  );
}

function PlannerAssignmentQueue({
  items,
  teamUsers,
  dashboardTab,
}: {
  items: OwnerDashboardData["plannerCalendarItems"];
  teamUsers: DashboardUser[];
  dashboardTab?: OwnerDashboardTab;
}) {
  const assignableItems = items
    .filter((item) => item.opsAssignable && !item.isDeleted && !item.isCancelled)
    .slice(0, 8);

  if (!assignableItems.length) {
    return (
      <div className="rounded-3xl border border-dashed border-line bg-muted/20 p-5 text-sm text-muted">
        Belum ada agenda Planner yang ditandai siap dibuat menjadi progress OPS.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {assignableItems.map((item) => (
        <form
          action={createProgressFromPlannerAction}
          className="grid gap-3 rounded-3xl border border-line bg-white p-4 xl:grid-cols-[1.2fr_0.9fr_0.9fr_auto]"
          key={item.id}
        >
          <input name="dashboardTab" type="hidden" value={dashboardTab ?? "daily"} />
          <input name="plannerMirrorId" type="hidden" value={item.id} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
            <p className="mt-1 text-xs text-muted">
              {formatDate(item.eventDate)} • {[item.startTime, item.endTime].filter(Boolean).join(" - ") || "Jam belum diisi"}
            </p>
            <p className="mt-1 truncate text-xs text-muted">{item.brand || "Brand belum diisi"}</p>
          </div>
          <label className="space-y-1 text-xs font-semibold text-foreground">
            Karyawan
            <select className="h-11 w-full rounded-2xl border border-line bg-white px-3 text-sm" name="userId" required>
              <option value="">Pilih karyawan</option>
              {teamUsers.map((user) => (
                <option key={user.id} value={user.id}>{user.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold text-foreground">
            Jenis progress
            <select className="h-11 w-full rounded-2xl border border-line bg-white px-3 text-sm" name="pekerjaan" required>
              <option value="">Pilih pekerjaan</option>
              {JOB_OPTIONS.map((option) => (
                <option key={option.name} value={option.name}>{option.name}</option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <ActionButton pendingLabel="Membuat...">Buat progress</ActionButton>
          </div>
        </form>
      ))}
    </div>
  );
}

function OwnerPanel({ data }: { data: OwnerDashboardData }) {
  const isDailyTab = data.activeTab === "daily";
  const isAddonTab = data.activeTab === "addon";
  const isKpiTab = data.activeTab === "kpi";
  const isSlipTab = data.activeTab === "slip";
  const isSalesMarketingTab = data.activeTab === "sales-marketing";

  return (
    <div className="space-y-5">
      <DailyWorklistPopup
        acked={data.dailyBriefingAcked}
        briefingType="team-worklist"
        mode="team"
        rows={data.todayWorklist}
      />

      {isDailyTab ? (
        <>
          <OwnerDailyHero data={data} />

          <section className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
            <StatCard description="Jumlah user aktif di dalam aplikasi KPI." label="Total tim" value={String(data.teamSize)} />
            <StatCard description={`${data.attendanceSummary.late} karyawan terlambat hari ini.`} label="On time" tone="success" value={String(data.attendanceSummary.onTime)} />
            <StatCard description={`${data.completedProgressCount} pekerjaan sudah masuk fase closing.`} label="Progress berjalan" tone="pending" value={String(data.openProgressCount)} />
            <StatCard description="Item lembur dan koreksi absensi yang menunggu keputusan." label="Perlu verifikasi" tone="warning" value={String(data.attendanceReviewSummary.pendingReviewCount)} />
          </section>

          <PlannerCalendarPanel items={data.plannerCalendarItems} />

          <CollapsibleCardSection
            defaultOpen
            id="worklist-harian"
            title="Worklist hari ini"
            description="Pekerjaan aktif tim ditampilkan sebagai pusat kerja utama. Pilih karyawan untuk membuka rincian dan pembaruan status."
          >
            <ManagerProgressList dashboardTab="daily" layout="grid" rows={serializeProgressRows(data.recentProgress)} teamUsers={data.teamUsers} />
          </CollapsibleCardSection>

          <section className="grid gap-4 xl:grid-cols-2">
            <CollapsibleCardSection title="Tambah worklist" description="Buka form ini saat perlu menambahkan pekerjaan baru untuk anggota tim.">
              <CreateProgressForm dashboardTab="daily" teamUsers={data.teamUsers} />
            </CollapsibleCardSection>

            <CollapsibleCardSection title="Agenda Planner siap diproses" description="Ubah agenda Planner yang sudah ditandai menjadi progress OPS.">
              <PlannerAssignmentQueue dashboardTab="daily" items={data.plannerCalendarItems} teamUsers={data.teamUsers} />
            </CollapsibleCardSection>
          </section>

          <CollapsibleCardSection title="Absensi hari ini" description="Daftar lengkap status check-in, check-out, OFF, serta karyawan yang belum hadir.">
            <AttendanceTable allowPayValueEdit compact maxHeightClass="xl:max-h-[620px]" rows={data.attendanceToday} emptyDescription="Belum ada karyawan aktif yang bisa ditampilkan." />
          </CollapsibleCardSection>

          <CollapsibleCardSection title="Riwayat pekerjaan selesai" description="Rekap deliverable yang sudah closing dan tidak lagi berada di worklist aktif.">
            <CompletedProgressRecap allowDelete rows={data.completedProgressRows} emptyDescription="Belum ada item yang closing. Setelah admin atau owner melakukan closing, ringkasan akan tampil di sini." />
          </CollapsibleCardSection>

          <CollapsibleCardSection title="STOP CARD masuk" description="Laporan anonim tim tetap tersedia, tetapi tidak memenuhi dashboard saat tidak sedang diperiksa.">
            <OwnerStopCardList rows={data.stopCards} />
          </CollapsibleCardSection>
        </>
      ) : null}

      {isAddonTab ? (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatCard
              description={
                data.selectedMonitoringUserName
                  ? `Akumulasi lembur ${data.selectedMonitoringUserName} pada ${data.selectedMonitoringPeriodLabel}.`
                  : `Akumulasi lembur seluruh karyawan pada ${data.selectedMonitoringPeriodLabel}.`
              }
              label="Total lembur"
              tone="success"
              value={formatHours(data.overtimeMonthlyTotalHours)}
            />
            <StatCard
              description={
                data.selectedMonitoringUserName
                  ? `Item yang menunggu verifikasi lembur untuk ${data.selectedMonitoringUserName} pada ${data.selectedMonitoringPeriodLabel}.`
                  : `Jumlah item yang menunggu verifikasi lembur pada ${data.selectedMonitoringPeriodLabel}.`
              }
              label="Perlu verifikasi"
              tone="warning"
              value={String(data.attendanceReviewSummary.pendingReviewCount)}
            />
            <StatCard
              description="Jumlah absensi yang sudah melewati pergantian hari tanpa check-out aktual."
              label="Belum check-out"
              tone="warning"
              value={String(data.attendanceReviewSummary.missingCheckoutCount)}
            />
            <StatCard
              description="Akumulasi menit lembur yang sudah disetujui pada hasil review rule v2."
              label="Lembur disetujui"
              tone="success"
              value={formatMinutesAsHours(data.attendanceReviewSummary.approvedMinutesTotal)}
            />
          </section>

          <CardSection title="Monitoring lembur" description="Owner bisa memantau jam lembur berdasarkan rentang tanggal serta karyawan yang dipilih, lalu mengekspor CSV yang sama persis dengan filter aktif.">
            <OwnerWorkTrackingPanel data={data} />
          </CardSection>

          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <StatCard
              description="Pengajuan koreksi check-out yang masuk dari karyawan."
              label="Koreksi diajukan"
              tone="pending"
              value={String(data.attendanceReviewSummary.correctionRequestCount)}
            />
            <StatCard
              description="Jumlah review yang ditolak pada daftar verifikasi overtime."
              label="Ditolak"
              tone="default"
              value={String(data.attendanceReviewSummary.rejectedCount)}
            />
            <StatCard
              description="Review lembur yang sudah disetujui penuh atau sebagian."
              label="Disetujui"
              tone="success"
              value={String(data.attendanceReviewSummary.approvedCount)}
            />
          </section>

          <CardSection title="Verifikasi lembur & koreksi absensi" description="Owner dan admin dapat memutuskan kandidat lembur, absensi belum check-out, serta koreksi check-out tanpa mengubah timestamp aktual secara sembarangan.">
            <AttendanceVerificationQueue data={data} />
          </CardSection>

        </>
      ) : null}

      {isKpiTab ? (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <StatCard
              description={`Status final KPI untuk ${data.monthlyKpiPeriodLabel}.`}
              label="Status KPI"
              tone={data.monthlyKpiIsFinal ? "success" : "pending"}
              value={data.monthlyKpiIsFinal ? "Final" : "Dinamis"}
            />
            <StatCard
              description={`Bonus pool aktif untuk tahun ${data.activeFinanceYear}.`}
              label="Bonus pool"
              value={data.finance ? formatCurrency(data.finance.bonusPool) : "-"}
            />
            <StatCard
              description="Jumlah karyawan yang masuk simulasi bonus tahunan."
              label="Eligible bonus"
              tone="success"
              value={String(data.bonusPreview.length)}
            />
          </section>

          <CardSection title="Kontrol KPI & finance" description="Semua aksi yang mempengaruhi KPI dan bonus pool tahunan dipusatkan di tab ini agar tab Daily tetap fokus ke operasional harian.">
            <div className="grid gap-4 xl:grid-cols-[0.62fr_0.38fr]">
              <div className="space-y-4">
                <FinanceForm dashboardTab="kpi" data={data} />
              </div>
              <SyncKpiCard dashboardTab="kpi" />
            </div>
          </CardSection>

          <div className="grid gap-6 xl:grid-cols-2">
            <CardSection title="Status KPI final" description="Periode yang sudah dikunci tampil di sini agar owner cepat mengetahui bulan evaluasi mana yang hasilnya sudah final.">
              <LockedKpiStatusCard rows={data.lockedKpiMonths} />
            </CardSection>
            <CardSection title="Nilai KPI final" description="Panel ini menampilkan nilai KPI yang sudah terkunci agar owner bisa melihat angka final tanpa masuk ke halaman Pengaturan.">
              <LockedKpiValuesPanel data={data} />
            </CardSection>
          </div>

          <CardSection title="KPI bulanan tim" description="Owner dapat memantau KPI bulanan seluruh tim dari skor kinerja dan disiplin yang sudah dihitung.">
            <OwnerMonthlyKpiStatus
              lock={data.selectedKpiMonthLock}
              monthOptions={data.kpiMonthOptions}
              selectedMonthKey={data.selectedKpiMonth?.key ?? ""}
              isFinal={data.monthlyKpiIsFinal}
              periodLabel={data.monthlyKpiPeriodLabel}
            />
            <MonthlyKpiTable rows={data.monthlyKpis} emptyDescription="Belum ada KPI bulanan. Jalankan sync KPI setelah data absensi dan progres mulai terisi." />
          </CardSection>

          <CardSection title="Progress KPI karyawan" description="Grafik ini membantu owner melihat pergerakan KPI tiap karyawan dari bulan ke bulan agar tren naik, turun, atau stagnan lebih mudah terbaca.">
            <KpiTrendChart months={data.kpiTrendMonths} series={data.kpiTrendSeries} />
          </CardSection>

          <CardSection title="Simulasi uang per karyawan" description="Owner bisa menguji pembagian uang berdasarkan rata-rata KPI pada rentang bulan yang dipilih, tanpa mengubah data KPI asli.">
            <KpiMoneySimulationPanel data={data} />
          </CardSection>
        </>
      ) : null}

      {isSalesMarketingTab ? (
        <CardSection title="Sales & Marketing" description="Monitoring marketing, prospek, follow up, transaksi sales, dan review laporan tim.">
          <SalesMarketingOwnerPanel data={data.salesMarketing} />
        </CardSection>
      ) : null}

      {isSlipTab ? (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatCard
              description="Karyawan yang sedang dipilih untuk kalkulasi slip gaji."
              label="Karyawan aktif"
              value={data.slipGaji.selectedUserName ?? "Belum dipilih"}
            />
            <StatCard
              description="Periode bulan yang sedang dipakai untuk membaca data absensi, lembur, dan KPI."
              label="Periode aktif"
              value={data.slipGaji.selectedMonthLabel}
            />
            <StatCard
              description="Total jam lembur pada periode yang dipilih."
              label="Total lembur"
              tone="success"
              value={formatHours(data.slipGaji.overtimeTotalHours)}
            />
          </section>

          <CardSection
            title="Slip Gaji"
            description="Halaman ini hanya membaca data existing untuk membantu owner menghitung slip gaji dan export PDF tanpa mengubah absensi, lembur, maupun KPI."
          >
            <SlipGajiPanelClient
              key={`${data.slipGaji.selectedUserId || "all"}:${data.slipGaji.selectedMonthKey || "none"}`}
              data={data.slipGaji}
              teamUsers={data.teamUsers}
            />
            </CardSection>
        </>
      ) : null}
    </div>
  );
}

function AdminPanel({ data }: { data: AdminDashboardData }) {
  const isWorklistAdmin = Boolean(data.isWorklistAdmin);

  return (
    <div className="space-y-6">
      <DailyWorklistPopup
        acked={data.dailyBriefingAcked}
        briefingType="team-worklist"
        mode="team"
        rows={data.todayWorklist}
      />
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard description="Baris progres yang masih aktif dan belum closing." label="Progress aktif" tone="pending" value={String(data.openProgressCount)} />
        <StatCard description="Baris progres yang sudah masuk completed list." label="Progress selesai" tone="success" value={String(data.completedProgressCount)} />
        {isWorklistAdmin ? (
          <StatCard description="Jumlah nilai KPI karyawan pada bulan berjalan yang bisa dipantau." label="KPI bulan ini" tone="success" value={String(data.monthlyKpis.length)} />
        ) : (
          <>
            <StatCard description="Ringkasan check-in tepat waktu hari ini." label="On time" tone="success" value={String(data.attendanceSummary.onTime)} />
            <StatCard description="Ringkasan keterlambatan hari ini." label="Terlambat" tone="warning" value={String(data.attendanceSummary.late)} />
          </>
        )}
      </section>
      <PlannerCalendarPanel
        description="Agenda dari Planner ditampilkan read-only agar admin bisa melihat jadwal tanpa membuka tab baru."
        items={data.plannerCalendarItems}
      />
      {isWorklistAdmin ? (
        <CardSection title="Tambah worklist" description="Admin Worklist dapat menambahkan pekerjaan baru untuk karyawan aktif.">
          <CreateProgressForm teamUsers={data.teamUsers} />
        </CardSection>
      ) : (
        <CardSection title="Aksi admin" description="Admin dapat menambahkan pekerjaan baru dan menjalankan ulang sinkron KPI bila ada banyak update."><div className="grid gap-4 xl:grid-cols-[0.65fr_0.35fr]"><CreateProgressForm teamUsers={data.teamUsers} /><SyncKpiCard /></div></CardSection>
      )}
      <CardSection title="Agenda Planner untuk progress" description="Gunakan agenda Planner yang sudah ditandai siap diproses sebagai sumber pembuatan progress lama.">
        <PlannerAssignmentQueue items={data.plannerCalendarItems} teamUsers={data.teamUsers} />
      </CardSection>
      <CardSection title="Tabel daily progress" description="Admin memegang kontrol utama pada tabel progres harian, termasuk assignment, revisi, done, dan closing."><ManagerProgressList rows={serializeProgressRows(data.progressRows)} teamUsers={data.teamUsers} /></CardSection>
      <CardSection title="Completed list" description="Ringkasan pekerjaan yang sudah closing membantu admin mengecek backlog yang benar-benar selesai."><CompletedProgressRecap rows={data.completedProgressRows} emptyDescription="Belum ada pekerjaan yang dipindahkan ke completed list." /></CardSection>
      {!isWorklistAdmin ? (
        <CardSection title="Reimburst & Add On" description="Input Add On baru dan tagihan Reimburst sekarang dipisahkan dari dashboard admin agar tidak tercampur dengan monitoring lembur dan payroll."><LegacyAddonRedirectNotice /></CardSection>
      ) : null}
      <CardSection title="KPI bulanan terbaru" description="Admin bisa memakai tabel ini untuk melihat performa terbaru sebelum review dengan owner."><MonthlyKpiTable rows={data.monthlyKpis} emptyDescription="Belum ada perhitungan KPI yang tersimpan untuk ditinjau admin." /></CardSection>
    </div>
  );
}

function EmployeePanel({
  activeTab,
  data,
}: {
  activeTab: "dashboard" | "progress" | "overtime" | "sales-marketing";
  data: EmployeeDashboardData;
}) {
  if (activeTab === "sales-marketing") {
    return (
      <div className="space-y-6">
        <CardSection title="Sales & Marketing" description="Input aktivitas marketing, prospek, sales, dan evidence Google Drive.">
          <SalesMarketingEmployeePanel data={data.salesMarketing} />
        </CardSection>
      </div>
    );
  }

  if (activeTab === "progress") {
    return (
      <div className="space-y-6">
        <PlannerCalendarPanel
          description="Agenda Planner tampil read-only. Progress pribadi tetap diupdate melalui form progress OPS seperti biasa."
          items={data.plannerCalendarItems}
        />
        <CardSection title="Progress Kerja" description="Kelola update pekerjaan yang menjadi tanggung jawab Anda. Data dan validasi tetap memakai sistem progress existing.">
          <EmployeeProgressList rows={data.progressRows} />
        </CardSection>
      </div>
    );
  }

  if (activeTab === "overtime") {
    return (
      <div className="space-y-6">
        <CardSection title="Status absensi & lembur v2" description="Panel ini menampilkan status kedatangan, status kepulangan, kandidat lembur, dan pengajuan koreksi check-out sesuai aturan absensi yang baru.">
          <EmployeeAttendanceV2Panel data={data} />
        </CardSection>
        <CardSection title="Riwayat & Rekap Lembur" description="Ringkasan potensi lembur, status persetujuan, dan total lembur yang telah disetujui pada bulan berjalan.">
          <EmployeeOvertimePanel data={data} />
        </CardSection>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <DailyWorklistPopup
        acked={data.dailyBriefingAcked}
        briefingType="employee-worklist"
        mode="employee"
        rows={data.todayWorklist}
      />
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <StatCard description="Status absensi Anda untuk hari ini." label="Status hari ini" tone={data.attendanceToday ? attendanceTone(data.attendanceToday.status) : "pending"} value={data.attendanceToday ? attendanceLabel(data.attendanceToday.status) : "Belum check-in"} />
        <StatCard description="Waktu masuk terakhir yang tercatat hari ini." label="Check-in" value={data.attendanceToday ? formatDateTime(data.attendanceToday.checkIn) : "-"} />
        <StatCard description="Waktu pulang terakhir yang tercatat hari ini." label="Check-out" value={data.attendanceToday ? formatDateTime(data.attendanceToday.checkOut) : "-"} />
      </section>
      <EmployeeOvertimeAttentionBanner data={data} />
      <CardSection title="Attendance system" description="Bagian ini adalah pusat absensi pribadi Anda untuk hari berjalan."><AttendanceActions data={data} /></CardSection>
      <CardSection title="Rekap penghasilan saya" description="Ringkasan ini bersifat estimasi bulan berjalan. Reimbursement ditampilkan terpisah dari penghasilan.">
        <EmployeeEarningSummary data={data} />
      </CardSection>
      <CardSection title="Progress kerja hari ini" description="Ringkasan singkat pekerjaan aktif. Buka tab Progress Kerja untuk update tanggal selesai atau revisi done.">
        <EmployeeProgressTodaySummary rows={data.progressRows} />
      </CardSection>
      <CardSection title="STOP CARD" description="Gunakan ruang ini untuk menceritakan situasi yang terjadi di kantor. Owner akan membaca isi laporan tanpa melihat identitas pengirim.">
        <div className="grid gap-4 xl:grid-cols-[0.44fr_0.56fr]">
          <EmployeeStopCardForm />
          <EmployeeStopCardHistory rows={data.stopCards} />
        </div>
      </CardSection>
      <CardSection title="Ringkasan KPI pribadi" description="Ringkasan ini membantu karyawan memahami cara KPI dibaca tanpa harus membuka tabel mentah."><EmployeeSummary data={data} /></CardSection>
      <CardSection title="Riwayat absensi pribadi" description="Tujuh catatan absensi terakhir akan muncul di sini sebagai referensi pola kedisiplinan pribadi."><AttendanceTable rows={data.recentAttendance} emptyDescription="Belum ada riwayat absensi. Setelah mulai check-in, riwayat pribadi akan tampil di sini." /></CardSection>
    </div>
  );
}

export const DashboardPanels = { Owner: OwnerPanel, Admin: AdminPanel, Employee: EmployeePanel };
