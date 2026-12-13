"use client";

import type { PayScheme } from "@prisma/client";
import { useActionState, useMemo, useState } from "react";

import {
  saveEmployeeCompensationAction,
  type CompensationState,
} from "@/app/settings/actions";
import { formatCurrency, formatDate } from "@/lib/utils";

type CompensationRecord = {
  id: string;
  payScheme: PayScheme;
  monthlySalary: number | null;
  dailyRate: number | null;
  effectiveFrom: string;
  effectiveUntil: string | null;
  createdByName: string | null;
};

type EmployeeCompensationSummary = {
  userId: string;
  userName: string;
  current: CompensationRecord | null;
  history: CompensationRecord[];
};

type SettingsCompensationFormProps = {
  summaries: EmployeeCompensationSummary[];
};

const initialState: CompensationState = {
  error: null,
  success: null,
};

const MONTHLY_PAY_SCHEME = "MONTHLY" as PayScheme;
const DAILY_PAY_SCHEME = "DAILY" as PayScheme;

function schemeLabel(value: PayScheme) {
  return value === DAILY_PAY_SCHEME ? "Harian" : "Bulanan";
}

function formatRecordValue(record: CompensationRecord | null) {
  if (!record) {
    return "Belum dikonfigurasi";
  }

  if (record.payScheme === DAILY_PAY_SCHEME) {
    return `${formatCurrency(record.dailyRate ?? 0)} / hari`;
  }

  return `${formatCurrency(record.monthlySalary ?? 0)} / bulan`;
}

function toDateInputValue(value: Date) {
  return value.toISOString().slice(0, 10);
}

export function SettingsCompensationForm({ summaries }: SettingsCompensationFormProps) {
  const [state, formAction, isPending] = useActionState(
    saveEmployeeCompensationAction,
    initialState,
  );
  const [selectedUserId, setSelectedUserId] = useState(summaries[0]?.userId ?? "");
  const selectedSummary = useMemo(
    () => summaries.find((summary) => summary.userId === selectedUserId) ?? summaries[0] ?? null,
    [selectedUserId, summaries],
  );
  const [payScheme, setPayScheme] = useState<PayScheme>(
    selectedSummary?.current?.payScheme ?? MONTHLY_PAY_SCHEME,
  );

  const activeSummary = selectedSummary;
  const defaultMonthlySalary =
    activeSummary?.current?.payScheme === MONTHLY_PAY_SCHEME
      ? activeSummary.current.monthlySalary ?? 0
      : 0;
  const defaultDailyRate =
    activeSummary?.current?.payScheme === DAILY_PAY_SCHEME
      ? activeSummary.current.dailyRate ?? 0
      : 0;

  return (
    <section className="ui-panel p-5 md:p-6">
      <div className="ui-pill">Payroll</div>
      <h2 className="mt-4 text-[1.7rem] font-extrabold tracking-[-0.03em] text-foreground">
        Skema pengupahan karyawan
      </h2>
      <p className="mt-3 text-sm leading-7 text-muted">
        Hanya Owner yang dapat mengatur skema. Perubahan disimpan sebagai histori baru agar
        periode lama tetap memakai tarif yang berlaku saat itu.
      </p>

      <form
        action={formAction}
        className="ui-surface mt-5 grid gap-4 p-4 md:p-5 xl:grid-cols-2"
        onSubmit={(event) => {
          const employeeName = activeSummary?.userName ?? "karyawan";
          const label = schemeLabel(payScheme);
          const effectiveFrom = new FormData(event.currentTarget).get("effectiveFrom");

          if (
            !window.confirm(
              `Skema pengupahan ${employeeName} akan disimpan sebagai ${label} mulai ${effectiveFrom}. Lanjutkan?`,
            )
          ) {
            event.preventDefault();
          }
        }}
      >
        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Karyawan</span>
          <select
            className="ui-select"
            name="targetUserId"
            onChange={(event) => {
              const summary = summaries.find((item) => item.userId === event.target.value);
              setSelectedUserId(event.target.value);
              setPayScheme(summary?.current?.payScheme ?? MONTHLY_PAY_SCHEME);
            }}
            required
            value={selectedUserId}
          >
            {summaries.map((summary) => (
              <option key={summary.userId} value={summary.userId}>
                {summary.userName}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Skema</span>
          <select
            className="ui-select"
            name="payScheme"
            onChange={(event) => setPayScheme(event.target.value as PayScheme)}
            required
            value={payScheme}
          >
            <option value={MONTHLY_PAY_SCHEME}>Bulanan</option>
            <option value={DAILY_PAY_SCHEME}>Harian</option>
          </select>
        </label>

        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Gaji pokok bulanan</span>
          <input
            className="ui-input"
            defaultValue={defaultMonthlySalary ? String(defaultMonthlySalary) : ""}
            disabled={payScheme !== MONTHLY_PAY_SCHEME || isPending}
            inputMode="numeric"
            key={`${selectedUserId}-monthly`}
            name="monthlySalary"
            placeholder="Contoh: 4000000"
            type="text"
          />
        </label>

        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Tarif harian</span>
          <input
            className="ui-input"
            defaultValue={defaultDailyRate ? String(defaultDailyRate) : ""}
            disabled={payScheme !== DAILY_PAY_SCHEME || isPending}
            inputMode="numeric"
            key={`${selectedUserId}-daily`}
            name="dailyRate"
            placeholder="Contoh: 150000"
            type="text"
          />
        </label>

        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Berlaku mulai</span>
          <input
            className="ui-input"
            defaultValue={toDateInputValue(new Date())}
            name="effectiveFrom"
            required
            type="date"
          />
        </label>

        <div className="rounded-[20px] border border-line bg-white px-4 py-4 text-sm leading-6 text-muted">
          <p className="font-semibold text-foreground">Skema aktif</p>
          <p className="mt-1">
            {activeSummary?.current ? schemeLabel(activeSummary.current.payScheme) : "Belum ada"} -{" "}
            {formatRecordValue(activeSummary?.current ?? null)}
          </p>
          <p className="mt-1">
            Berlaku sejak{" "}
            {activeSummary?.current
              ? formatDate(new Date(activeSummary.current.effectiveFrom))
              : "-"}
          </p>
        </div>

        {state.error ? (
          <div className="rounded-[20px] border border-warning/15 bg-warning/10 px-4 py-3 text-sm text-warning xl:col-span-2">
            {state.error}
          </div>
        ) : null}

        {state.success ? (
          <div className="rounded-[20px] border border-success/15 bg-success/10 px-4 py-3 text-sm text-success xl:col-span-2">
            {state.success}
          </div>
        ) : null}

        <div className="xl:col-span-2">
          <button
            className="button-press ui-button-primary disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isPending || summaries.length === 0}
            type="submit"
          >
            {isPending ? "Menyimpan..." : "Simpan skema pengupahan"}
          </button>
        </div>
      </form>

      <div className="ui-surface mt-5 p-4 md:p-5">
        <h3 className="text-lg font-semibold text-foreground">Histori kompensasi</h3>
        <div className="mt-4 grid gap-3">
          {(activeSummary?.history ?? []).length === 0 ? (
            <p className="rounded-[20px] border border-dashed border-line bg-white px-4 py-4 text-sm text-muted">
              Belum ada histori kompensasi.
            </p>
          ) : (
            activeSummary?.history.map((record) => (
              <div className="rounded-[20px] border border-line bg-white px-4 py-4" key={record.id}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-semibold text-foreground">{schemeLabel(record.payScheme)}</p>
                  <p className="text-sm font-semibold text-foreground">{formatRecordValue(record)}</p>
                </div>
                <p className="mt-2 text-sm leading-6 text-muted">
                  {formatDate(new Date(record.effectiveFrom))} sampai{" "}
                  {record.effectiveUntil ? formatDate(new Date(record.effectiveUntil)) : "sekarang"}
                  {record.createdByName ? ` - dibuat oleh ${record.createdByName}` : ""}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
