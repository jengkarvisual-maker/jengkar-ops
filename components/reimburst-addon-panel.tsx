"use client";

import { BillingSubmissionStatus, BillingSubmissionType } from "@prisma/client";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleDollarSign, FileClock, ReceiptText } from "lucide-react";

import {
  cancelBillingSubmissionAction,
  hideBillingSubmissionFromEmployeeAction,
  hideBillingSubmissionFromOwnerAction,
  markBillingSubmissionPaidAction,
  submitBillingSubmissionAction,
} from "@/app/reimburst-addon/actions";
import {
  ADDON_WORK_TYPE_OPTIONS,
  ALL_BILLING_SUBMISSION_FILTER,
  BILLING_BRAND_OPTIONS,
  BILLING_STATUS_FILTER_OPTIONS,
  BILLING_TYPE_OPTIONS,
  CANCELLATION_REASON_OPTIONS,
  calculateAddonSubmissionTotal,
  getAddonWorkRate,
  getAddonWorkTypeLabel,
  getAddonWorkUnit,
  getBillingBrandLabel,
  getBillingTypeLabel,
  getCancellationReasonLabel,
  getTelegramDeliveryStatusLabel,
} from "@/lib/billing-submissions";
import { formatCurrency, formatDate, formatDateInput, formatDateTime } from "@/lib/utils";
import type {
  BillingSubmissionHistoryItem,
  BillingSubmissionOwnerItem,
  ReimburstAddonPageData,
} from "@/types/billing-submissions";

type ReimburstAddonPanelProps = {
  data: ReimburstAddonPageData;
};

const initialSubmitBillingSubmissionState = {
  error: null,
  success: null,
  warning: null,
  resetToken: null,
};

function createSubmissionKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `submit-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function todayDateInput() {
  return formatDateInput(new Date());
}

function parseMoneyInput(value: string) {
  return value.replace(/[^\d]/g, "");
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="ui-surface border-dashed px-5 py-8 text-center">
      <p className="text-lg font-semibold text-foreground">{title}</p>
      <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-muted">{description}</p>
    </div>
  );
}

function TelegramStatusBadge({
  status,
}: {
  status: BillingSubmissionHistoryItem["telegramStatus"];
}) {
  return (
    <div
      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
        status === "SENT"
          ? "border-success/15 bg-success/10 text-success"
          : status === "FAILED"
            ? "border-warning/15 bg-warning/10 text-warning"
            : "border-pending/15 bg-pending/10 text-pending"
      }`}
    >
      Telegram {getTelegramDeliveryStatusLabel(status)}
    </div>
  );
}

function PaidStatusBadge({ isPaid }: { isPaid: boolean }) {
  return (
    <div
      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
        isPaid
          ? "border-accent/15 bg-accent/10 text-accent"
          : "border-line bg-white text-muted"
      }`}
    >
      {isPaid ? "Sudah Dibayar" : "Belum Dibayar"}
    </div>
  );
}

function BillingStatusBadge({
  item,
}: {
  item: BillingSubmissionHistoryItem | BillingSubmissionOwnerItem;
}) {
  if (item.status === BillingSubmissionStatus.CANCELED) {
    return (
      <div className="rounded-full border border-danger/15 bg-danger/10 px-3 py-1 text-xs font-semibold text-danger">
        Dibatalkan
      </div>
    );
  }

  return <PaidStatusBadge isPaid={item.isPaid} />;
}

function CancellationSummary({ item }: { item: BillingSubmissionHistoryItem | BillingSubmissionOwnerItem }) {
  if (item.status !== BillingSubmissionStatus.CANCELED) {
    return null;
  }

  return (
    <div className="mt-3 rounded-[18px] border border-danger/15 bg-danger/5 px-4 py-3 text-sm leading-6 text-muted">
      <p className="font-semibold text-danger">Data dibatalkan</p>
      <p>
        {item.canceledByName ? `Oleh ${item.canceledByName}` : "Oleh owner/admin"} pada{" "}
        {item.canceledAt ? formatDateTime(item.canceledAt) : "-"}
      </p>
      <p>Alasan: {getCancellationReasonLabel(item.cancellationReason)}</p>
      <p className="whitespace-pre-wrap break-words">Keterangan: {item.cancellationNote ?? "-"}</p>
      {item.duplicateOfSubmissionId ? <p>Referensi data asli: {item.duplicateOfSubmissionId}</p> : null}
    </div>
  );
}

function CancelBillingModal({
  item,
  onClose,
  returnTo,
}: {
  item: BillingSubmissionOwnerItem;
  onClose: () => void;
  returnTo: string;
}) {
  const amount =
    item.billingType === BillingSubmissionType.REIMBURSEMENT
      ? item.reimbursementAmount ?? 0
      : item.addonTotal ?? 0;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/35 px-4 py-6">
      <div
        aria-modal="true"
        className="ui-panel max-h-[88vh] w-full max-w-2xl overflow-y-auto p-5 md:p-6"
        role="dialog"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex rounded-full border border-danger/15 bg-danger/10 px-3 py-1 text-xs font-semibold text-danger">
              Konfirmasi pembatalan
            </div>
            <h3 className="mt-4 text-xl font-bold text-foreground">Batalkan Data</h3>
            <p className="mt-2 text-sm leading-7 text-muted">
              Data tidak akan dihapus, tetapi statusnya berubah menjadi Dibatalkan dan tidak masuk rekap pembayaran.
            </p>
          </div>
          <button className="ui-button-secondary h-10 px-4" onClick={onClose} type="button">
            Kembali
          </button>
        </div>

        <div className="mt-5 grid gap-3 rounded-[20px] border border-line bg-surface p-4 text-sm md:grid-cols-2">
          <p><span className="font-semibold text-foreground">Karyawan:</span> {item.userName}</p>
          <p><span className="font-semibold text-foreground">Jenis:</span> {getBillingTypeLabel(item.billingType)}</p>
          <p><span className="font-semibold text-foreground">Tanggal:</span> {formatDate(item.transactionDate)}</p>
          <p><span className="font-semibold text-foreground">Brand:</span> {getBillingBrandLabel(item.brand)}</p>
          <p><span className="font-semibold text-foreground">Nominal:</span> {formatCurrency(amount)}</p>
          <p className="md:col-span-2"><span className="font-semibold text-foreground">Keterangan:</span> {item.description}</p>
        </div>

        <form action={cancelBillingSubmissionAction} className="mt-5 space-y-4">
          <input name="submissionId" type="hidden" value={item.id} />
          <input name="returnTo" type="hidden" value={returnTo} />
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-foreground">Alasan Pembatalan</span>
            <select className="ui-select" name="cancellationReason" required>
              <option value="">Pilih alasan</option>
              {CANCELLATION_REASON_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-foreground">ID Data Asli jika Data Ganda (opsional)</span>
            <input className="ui-input" name="duplicateOfSubmissionId" placeholder="Isi bila ada data asli yang dipertahankan" />
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-foreground">Keterangan Pembatalan</span>
            <textarea
              className="ui-textarea min-h-28"
              maxLength={2000}
              name="cancellationNote"
              placeholder="Wajib diisi agar alasan pembatalan tercatat di riwayat."
              required
            />
          </label>
          <div className="sticky bottom-0 -mx-5 flex flex-col-reverse gap-3 border-t border-line bg-white/95 px-5 pb-1 pt-4 backdrop-blur sm:flex-row sm:justify-end md:-mx-6 md:px-6">
            <button className="ui-button-secondary" onClick={onClose} type="button">Tidak, Kembali</button>
            <button
              className="button-press inline-flex h-11 items-center justify-center rounded-full bg-[#b91c1c] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#991b1b] focus:outline-none focus:ring-2 focus:ring-[#b91c1c]/25"
              type="submit"
            >
              Ya, Batalkan Data
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SubmissionDetailCard({
  item,
  showOwnerName = false,
  returnTo,
}: {
  item: BillingSubmissionHistoryItem | BillingSubmissionOwnerItem;
  showOwnerName?: boolean;
  returnTo: string;
}) {
  const [cancelItem, setCancelItem] = useState<BillingSubmissionOwnerItem | null>(null);
  const isCanceled = item.status === BillingSubmissionStatus.CANCELED;

  return (
    <article className={`ui-card flex h-full flex-col px-4 py-4 ${isCanceled ? "opacity-75" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {showOwnerName && "userName" in item ? (
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              {item.userName}
            </p>
          ) : null}
          <p className={`font-semibold text-foreground ${showOwnerName && "userName" in item ? "mt-1" : ""}`}>
            {getBillingTypeLabel(item.billingType)}
          </p>
          <p className="mt-1 text-sm text-muted">
            {formatDate(item.transactionDate)} - {getBillingBrandLabel(item.brand)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BillingStatusBadge item={item} />
          <TelegramStatusBadge status={item.telegramStatus} />
        </div>
      </div>

      <div className="mt-3 rounded-[18px] border border-line bg-surface px-4 py-3 text-sm leading-6 text-muted">
        {item.billingType === BillingSubmissionType.REIMBURSEMENT ? (
          <p>
            Nominal:{" "}
            <span className="font-semibold text-foreground">
              {formatCurrency(item.reimbursementAmount ?? 0)}
            </span>
          </p>
        ) : item.addonWorkType ? (
          <>
            <p>
              Pekerjaan:{" "}
              <span className="font-semibold text-foreground">
                {getAddonWorkTypeLabel(item.addonWorkType)}
              </span>
            </p>
            <p>
              Jumlah:{" "}
              <span className="font-semibold text-foreground">
                {item.addonQuantity ?? 0} {getAddonWorkUnit(item.addonWorkType)}
              </span>
            </p>
            <p>
              Harga satuan:{" "}
              <span className="font-semibold text-foreground">
                {formatCurrency(item.addonUnitRate ?? 0)}
              </span>
            </p>
            <p>
              Total:{" "}
              <span className="font-semibold text-foreground">
                {formatCurrency(item.addonTotal ?? 0)}
              </span>
            </p>
          </>
        ) : null}
      </div>

      <p className="mt-3 flex-1 whitespace-pre-wrap break-words text-sm leading-6 text-muted">
        {item.description}
      </p>
      <CancellationSummary item={item} />

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs leading-5 text-muted">
        <span>Dibuat {formatDateTime(item.createdAt)}</span>
        <span>Telegram terkirim {item.telegramSentAt ? formatDateTime(item.telegramSentAt) : "-"}</span>
        {item.isPaid ? <span>Dibayar {item.paidAt ? formatDateTime(item.paidAt) : "-"}</span> : null}
        {"telegramError" in item && item.telegramError ? (
          <span className="text-warning">Error Telegram: {item.telegramError}</span>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {"userName" in item ? (
          <>
            {!item.isPaid ? (
              <form action={markBillingSubmissionPaidAction}>
                <input name="submissionId" type="hidden" value={item.id} />
                <input name="returnTo" type="hidden" value={returnTo} />
                <button
                  className="button-press inline-flex h-10 items-center justify-center rounded-full bg-foreground px-4 text-sm font-semibold text-white transition hover:opacity-90"
                  disabled={isCanceled}
                  type="submit"
                >
                  Tandai Sudah Dibayar
                </button>
              </form>
            ) : null}
            {!item.isPaid && !isCanceled ? (
              <button
                className="button-press inline-flex h-10 items-center justify-center rounded-full border border-danger/30 bg-white px-4 text-sm font-semibold text-danger transition hover:bg-danger/5"
                onClick={() => setCancelItem(item)}
                type="button"
              >
                Batalkan Data
              </button>
            ) : null}
            {item.isPaid ? (
              <form
                action={hideBillingSubmissionFromOwnerAction}
                onSubmit={(event) => {
                  if (!window.confirm("Sembunyikan tagihan ini dari panel owner?")) {
                    event.preventDefault();
                  }
                }}
              >
                <input name="submissionId" type="hidden" value={item.id} />
                <input name="returnTo" type="hidden" value={returnTo} />
                <button
                  className="button-press inline-flex h-10 items-center justify-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-foreground transition hover:border-accent/30 hover:text-accent"
                  type="submit"
                >
                  Sembunyikan
                </button>
              </form>
            ) : null}
          </>
        ) : null}

        {!("userName" in item) && item.isPaid && item.telegramStatus === "SENT" ? (
          <form
            action={hideBillingSubmissionFromEmployeeAction}
            onSubmit={(event) => {
              if (!window.confirm("Sembunyikan tagihan yang sudah dibayar ini dari riwayat Anda?")) {
                event.preventDefault();
              }
            }}
          >
            <input name="submissionId" type="hidden" value={item.id} />
            <input name="returnTo" type="hidden" value={returnTo} />
            <button
              className="button-press inline-flex h-10 items-center justify-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-foreground transition hover:border-accent/30 hover:text-accent"
              type="submit"
            >
              Sembunyikan
            </button>
          </form>
        ) : null}
      </div>
      {cancelItem ? (
        <CancelBillingModal item={cancelItem} onClose={() => setCancelItem(null)} returnTo={returnTo} />
      ) : null}
    </article>
  );
}

function OwnerSubmissionPanel({ data }: { data: ReimburstAddonPageData }) {
  if (!data.ownerFilters || !data.employeeOptions || !data.ownerRows) {
    return null;
  }

  const ownerRows = data.ownerRows;
  const paymentParams = new URLSearchParams();

  if (data.ownerFilters.startDate) paymentParams.set("start", data.ownerFilters.startDate);
  if (data.ownerFilters.endDate) paymentParams.set("end", data.ownerFilters.endDate);
  if (data.ownerFilters.startDate || data.ownerFilters.endDate) paymentParams.set("preset", "custom");
  if (data.ownerFilters.userId) paymentParams.set("employee", data.ownerFilters.userId);
  if (data.ownerFilters.brand !== ALL_BILLING_SUBMISSION_FILTER) {
    paymentParams.set("brand", data.ownerFilters.brand);
  }

  const hasOwnerExportFilters =
    data.ownerFilters.billingType !== ALL_BILLING_SUBMISSION_FILTER ||
    Boolean(data.ownerFilters.userId) ||
    data.ownerFilters.brand !== ALL_BILLING_SUBMISSION_FILTER ||
    Boolean(data.ownerFilters.startDate) ||
    Boolean(data.ownerFilters.endDate);

  function handleOwnerExportPdf() {
    if (!hasOwnerExportFilters) {
      window.alert("Pilih minimal satu filter sebelum export PDF.");
      return;
    }

    if (ownerRows.length === 0) {
      window.alert("Belum ada data tagihan aktif untuk filter yang dipilih.");
      return;
    }

    window.location.href = data.ownerExportHref ?? "/api/reimburst-addon/export";
  }

  return (
    <section className="ui-panel p-5 md:p-6">
      <div className="border-b border-line/80 pb-5">
        <div className="ui-pill w-fit">Panel Owner</div>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-[1.45rem] font-extrabold tracking-[-0.03em] text-foreground">
              Semua Tagihan Karyawan
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              Panel ini menampilkan seluruh submission tagihan dari karyawan. Gunakan filter untuk
              mempersempit rekap manual, lalu export PDF sesuai hasil yang sedang tampil.
            </p>
          </div>
          <div className="rounded-[18px] border border-line bg-surface px-4 py-3 text-right">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              Total hasil filter
            </p>
            <p className="mt-1 text-2xl font-extrabold tracking-[-0.03em] text-foreground">
              {ownerRows.length}
            </p>
            <Link
              className="mt-3 inline-flex text-xs font-semibold text-accent"
              href={`/payments${paymentParams.toString() ? `?${paymentParams.toString()}` : ""}`}
            >
              Buka Pembayaran Mingguan
            </Link>
          </div>
        </div>
      </div>

      <div className="pt-5">
        <form
          action="/reimburst-addon"
          className="rounded-[22px] border border-line bg-surface p-4"
          method="get"
        >
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
            <label className="space-y-2">
              <span className="text-sm font-semibold text-foreground">Jenis Tagihan</span>
              <select className="ui-select" defaultValue={data.ownerFilters.billingType} name="filterType">
                <option value={ALL_BILLING_SUBMISSION_FILTER}>Semua jenis tagihan</option>
                {BILLING_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2">
              <span className="text-sm font-semibold text-foreground">Nama</span>
              <select className="ui-select" defaultValue={data.ownerFilters.userId} name="filterUserId">
                <option value="">Semua karyawan</option>
                {data.employeeOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2">
              <span className="text-sm font-semibold text-foreground">Brand</span>
              <select className="ui-select" defaultValue={data.ownerFilters.brand} name="filterBrand">
                <option value={ALL_BILLING_SUBMISSION_FILTER}>Semua brand</option>
                {BILLING_BRAND_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2">
              <span className="text-sm font-semibold text-foreground">Status</span>
              <select className="ui-select" defaultValue={data.ownerFilters.status} name="filterStatus">
                {BILLING_STATUS_FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2">
              <span className="text-sm font-semibold text-foreground">Tanggal Awal</span>
              <input
                className="ui-input"
                defaultValue={data.ownerFilters.startDate}
                name="filterStartDate"
                type="date"
              />
            </label>

            <label className="space-y-2">
              <span className="text-sm font-semibold text-foreground">Tanggal Akhir</span>
              <input
                className="ui-input"
                defaultValue={data.ownerFilters.endDate}
                name="filterEndDate"
                type="date"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <button className="button-press ui-button-primary min-w-[150px]" type="submit">
              Terapkan Filter
            </button>
            <button
              className="button-press inline-flex h-11 min-w-[150px] items-center justify-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-foreground transition hover:border-accent/30 hover:text-accent"
              onClick={handleOwnerExportPdf}
              type="button"
            >
              Export PDF
            </button>
            <a
              className="button-press inline-flex h-11 min-w-[150px] items-center justify-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-foreground transition hover:border-accent/30 hover:text-accent"
              href="/reimburst-addon"
            >
              Reset
            </a>
          </div>
        </form>

        <div className="mt-5">
          {ownerRows.length === 0 ? (
            <EmptyState
              description="Belum ada tagihan karyawan untuk filter yang sedang dipilih."
              title="Tidak ada hasil"
            />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
              {ownerRows.map((item) => (
                <SubmissionDetailCard
                  item={item}
                  key={item.id}
                  returnTo={data.currentPath}
                  showOwnerName
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function ReimburstAddonPanel({ data }: ReimburstAddonPanelProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement | null>(null);
  const [state, formAction, isPending] = useActionState(
    submitBillingSubmissionAction,
    initialSubmitBillingSubmissionState,
  );
  const [billingType, setBillingType] = useState<BillingSubmissionType>(
    BillingSubmissionType.REIMBURSEMENT,
  );
  const [transactionDate, setTransactionDate] = useState(todayDateInput);
  const [reimbursementAmountInput, setReimbursementAmountInput] = useState("");
  const [addonWorkType, setAddonWorkType] = useState<string>(
    ADDON_WORK_TYPE_OPTIONS[0]?.value ?? "",
  );
  const [addonQuantity, setAddonQuantity] = useState("1");
  const [submissionKey, setSubmissionKey] = useState(createSubmissionKey);

  const selectedAddonOption = useMemo(
    () => ADDON_WORK_TYPE_OPTIONS.find((option) => option.value === addonWorkType) ?? null,
    [addonWorkType],
  );
  const parsedReimbursementAmount = useMemo(
    () => Number(reimbursementAmountInput || "0"),
    [reimbursementAmountInput],
  );
  const parsedAddonQuantity = useMemo(() => Number(addonQuantity || "0"), [addonQuantity]);
  const addonUnitRate = selectedAddonOption ? getAddonWorkRate(selectedAddonOption.value) : 0;
  const addonUnit = selectedAddonOption ? getAddonWorkUnit(selectedAddonOption.value) : "";
  const addonTotal =
    selectedAddonOption && Number.isInteger(parsedAddonQuantity) && parsedAddonQuantity > 0
      ? calculateAddonSubmissionTotal(selectedAddonOption.value, parsedAddonQuantity)
      : 0;
  const unpaidHistoryCount = data.history.filter(
    (item) => !item.isPaid && item.status !== BillingSubmissionStatus.CANCELED,
  ).length;

  useEffect(() => {
    if (!state.success && !state.warning) {
      return;
    }

    queueMicrotask(() => {
      formRef.current?.reset();
      setBillingType(BillingSubmissionType.REIMBURSEMENT);
      setTransactionDate(todayDateInput());
      setReimbursementAmountInput("");
      setAddonWorkType(ADDON_WORK_TYPE_OPTIONS[0]?.value ?? "");
      setAddonQuantity("1");
      setSubmissionKey(createSubmissionKey());
      router.refresh();
    });
  }, [router, state.resetToken, state.success, state.warning]);

  function handleBillingTypeChange(value: BillingSubmissionType) {
    setBillingType(value);
    setReimbursementAmountInput("");
    setAddonWorkType(ADDON_WORK_TYPE_OPTIONS[0]?.value ?? "");
    setAddonQuantity("1");
  }

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-3">
        <article className="ui-card flex items-center gap-3 px-4 py-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">
            <ReceiptText aria-hidden="true" size={20} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Form aktif</p>
            <p className="mt-1 truncate font-semibold text-foreground">Reimburst & Add On</p>
          </div>
        </article>
        <article className="ui-card flex items-center gap-3 px-4 py-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-pending/10 text-pending">
            <FileClock aria-hidden="true" size={20} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Riwayat saya</p>
            <p className="mt-1 font-semibold text-foreground">{data.history.length} submission</p>
          </div>
        </article>
        <article className="ui-card flex items-center gap-3 px-4 py-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-success/10 text-success">
            <CircleDollarSign aria-hidden="true" size={20} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Belum dibayar</p>
            <p className="mt-1 font-semibold text-foreground">{unpaidHistoryCount} tagihan</p>
          </div>
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-[0.86fr_1.14fr]">
        <form action={formAction} className="ui-panel grid gap-4 p-5 md:p-6" ref={formRef}>
          <input name="submissionKey" type="hidden" value={submissionKey} />
          <div className="flex items-start gap-3 border-b border-line/80 pb-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">
              <ReceiptText aria-hidden="true" size={20} />
            </span>
            <div>
              <div className="ui-pill w-fit">Form Tagihan</div>
              <p className="mt-2 text-sm leading-6 text-muted">
                Data disimpan lebih dulu, lalu notifikasi Telegram dikirim jika konfigurasi tersedia.
              </p>
            </div>
          </div>

          <label className="space-y-2">
            <span className="text-sm font-semibold text-foreground">Jenis Tagihan</span>
            <select
              className="ui-select"
              name="billingType"
              onChange={(event) =>
                handleBillingTypeChange(event.currentTarget.value as BillingSubmissionType)
              }
              required
              value={billingType}
            >
              {BILLING_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-2">
            <span className="text-sm font-semibold text-foreground">Nama</span>
            <input className="ui-input" readOnly type="text" value={data.userName} />
          </label>

          <label className="space-y-2">
            <span className="text-sm font-semibold text-foreground">Tanggal</span>
            <input
              className="ui-input"
              name="transactionDate"
              onChange={(event) => setTransactionDate(event.currentTarget.value)}
              required
              type="date"
              value={transactionDate}
            />
          </label>

          {billingType === BillingSubmissionType.REIMBURSEMENT ? (
            <label className="space-y-2">
              <span className="text-sm font-semibold text-foreground">Nominal</span>
              <input
                className="ui-input"
                inputMode="numeric"
                name="reimbursementAmount"
                onChange={(event) =>
                  setReimbursementAmountInput(parseMoneyInput(event.currentTarget.value))
                }
                placeholder="Contoh: 150000"
                required
                type="text"
                value={reimbursementAmountInput}
              />
              <p className="text-xs text-muted">
                {parsedReimbursementAmount > 0
                  ? formatCurrency(parsedReimbursementAmount)
                  : "Masukkan nominal Reimburst."}
              </p>
            </label>
          ) : (
            <div className="grid gap-4 rounded-[22px] border border-line bg-surface p-4">
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">
                  Jenis Pekerjaan Add On
                </span>
                <select
                  className="ui-select"
                  name="addonWorkType"
                  onChange={(event) => setAddonWorkType(event.currentTarget.value)}
                  required
                  value={addonWorkType}
                >
                  {ADDON_WORK_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Jumlah</span>
                <input
                  className="ui-input"
                  inputMode="numeric"
                  min={1}
                  name="addonQuantity"
                  onChange={(event) =>
                    setAddonQuantity(event.currentTarget.value.replace(/[^\d]/g, ""))
                  }
                  required
                  type="text"
                  value={addonQuantity}
                />
                <p className="text-xs text-muted">
                  {addonUnit ? `Satuan: ${addonUnit}` : "Masukkan jumlah pekerjaan."}
                </p>
              </label>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-[18px] border border-line bg-white px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                    Harga Satuan
                  </p>
                  <p className="mt-1 text-sm font-semibold text-foreground">
                    {formatCurrency(addonUnitRate)}
                    {addonUnit ? ` / ${addonUnit}` : ""}
                  </p>
                </div>
                <div className="rounded-[18px] border border-line bg-white px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                    Total Add On
                  </p>
                  <p className="mt-1 text-sm font-semibold text-foreground">
                    {formatCurrency(addonTotal)}
                  </p>
                </div>
              </div>
            </div>
          )}

          <label className="space-y-2">
            <span className="text-sm font-semibold text-foreground">Keperluan Brand</span>
            <select className="ui-select" name="brand" required>
              <option value="">Pilih brand</option>
              {BILLING_BRAND_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-2">
            <span className="text-sm font-semibold text-foreground">Keterangan Transaksi</span>
            <textarea
              className="ui-textarea placeholder:text-muted/70"
              maxLength={2000}
              name="description"
              placeholder={
                billingType === BillingSubmissionType.REIMBURSEMENT
                  ? "Jelaskan kegunaan Reimburst ini."
                  : "Jelaskan project atau konteks pekerjaan Add On ini."
              }
              required
            />
          </label>

          {state.error ? (
            <div className="rounded-[20px] border border-warning/15 bg-warning/10 px-4 py-3 text-sm leading-6 text-warning">
              {state.error}
            </div>
          ) : null}

          {state.success ? (
            <div className="rounded-[20px] border border-success/15 bg-success/10 px-4 py-3 text-sm leading-6 text-success">
              {state.success}
            </div>
          ) : null}

          {state.warning ? (
            <div className="rounded-[20px] border border-pending/15 bg-pending/10 px-4 py-3 text-sm leading-6 text-pending">
              {state.warning}
            </div>
          ) : null}

          <div>
            <button
              className="button-press ui-button-primary disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isPending}
              type="submit"
            >
              {isPending ? "Mengirim..." : "KIRIM"}
            </button>
          </div>
        </form>

        <section className="ui-panel min-w-0 p-5 md:p-6">
          <div className="border-b border-line/80 pb-5">
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-pending/10 text-pending">
                <FileClock aria-hidden="true" size={20} />
              </span>
              <div className="min-w-0">
                <div className="ui-pill w-fit">Riwayat Saya</div>
                <h2 className="mt-3 text-[1.35rem] font-extrabold tracking-[-0.03em] text-foreground">
                  Submission Reimburst & Add On
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Riwayat milik {data.userName}. Status Telegram menunjukkan pengiriman notifikasi.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-5">
            {data.history.length === 0 ? (
              <EmptyState
                description="Belum ada submission. Setelah Anda mengirim data, riwayatnya akan langsung tampil di sini."
                title="Belum ada submission"
              />
            ) : (
              <div className="space-y-3">
                {data.history.map((item) => (
                  <SubmissionDetailCard item={item} key={item.id} returnTo={data.currentPath} />
                ))}
              </div>
            )}
          </div>
        </section>
      </section>

      <OwnerSubmissionPanel data={data} />
    </div>
  );
}
