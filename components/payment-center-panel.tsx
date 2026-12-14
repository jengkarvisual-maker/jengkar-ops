"use client";

import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import {
  Banknote,
  CheckCircle2,
  Clock3,
  ReceiptText,
  UsersRound,
  WalletCards,
} from "lucide-react";

import { createWeeklyPaymentReceiptAction } from "@/app/payments/actions";
import type {
  PaymentCenterData,
  PaymentCenterEmployeeGroup,
  PaymentCenterItem,
} from "@/lib/payment-center";
import { formatCurrency, formatDate, formatDateInput } from "@/lib/utils";

type PaymentCenterPanelProps = {
  data: PaymentCenterData;
};

const OVERTIME_REVIEW_HREF = "/dashboard?tab=daily#attendance-verification-queue";

function formatMinutes(minutes?: number | null) {
  const safeMinutes = Math.max(0, Math.round(minutes ?? 0));
  const hours = Math.floor(safeMinutes / 60);
  const rest = safeMinutes % 60;

  if (hours <= 0) return `${rest} menit`;
  if (rest <= 0) return `${hours} jam`;
  return `${hours} jam ${rest} menit`;
}

function statusClass(tone: PaymentCenterEmployeeGroup["statusTone"]) {
  if (tone === "success") return "border-success/15 bg-success/10 text-success";
  if (tone === "warning") return "border-warning/15 bg-warning/10 text-warning";
  if (tone === "pending") return "border-pending/15 bg-pending/10 text-pending";
  return "border-line bg-white text-foreground";
}

function PaymentStatusBadge({
  label,
  tone,
}: {
  label: string;
  tone: PaymentCenterEmployeeGroup["statusTone"];
}) {
  return (
    <span className={`inline-flex w-fit items-center justify-center rounded-full border px-3 py-1 text-xs font-semibold ${statusClass(tone)}`}>
      {label}
    </span>
  );
}

function PaymentSubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      className="button-press inline-flex min-h-12 w-full items-center justify-center rounded-full border border-success/20 bg-success/10 px-5 py-3 text-center text-sm font-semibold leading-5 text-success transition hover:bg-success/15 focus:outline-none focus:ring-2 focus:ring-success/25 disabled:cursor-not-allowed disabled:opacity-50"
      disabled={disabled || pending}
      type="submit"
    >
      {pending ? "Memproses..." : "Konfirmasi Transfer & Buat PDF"}
    </button>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line/70 py-2.5 text-sm last:border-b-0">
      <span className="text-muted">{label}</span>
      <span className="text-right font-semibold text-foreground">{value}</span>
    </div>
  );
}

function StatCard({
  label,
  value,
  description,
  icon: Icon,
}: {
  label: string;
  value: string;
  description: string;
  icon: typeof UsersRound;
}) {
  return (
    <article className="rounded-[22px] border border-line bg-white p-4 shadow-[0_12px_30px_rgba(31,54,76,0.04)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
          <p className="mt-2 break-words text-[1.45rem] font-extrabold tracking-[-0.04em] text-foreground">{value}</p>
        </div>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">
          <Icon aria-hidden="true" size={18} strokeWidth={2.2} />
        </span>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted">{description}</p>
    </article>
  );
}

function itemTypeLabel(type: PaymentCenterItem["type"]) {
  if (type === "REIMBURSEMENT") return "Reimburst";
  if (type === "ADD_ON") return "Add On";
  return "Lembur";
}

function issueItemsForGroup(group: PaymentCenterEmployeeGroup) {
  return [
    ...group.reimbursement.items,
    ...group.addon.items,
    ...group.overtime.items,
  ].filter(
    (item) =>
      !item.selectable &&
      item.paymentStatus !== "PAID" &&
      item.cancellationStatus !== "CANCELED" &&
      item.approvalStatus !== "REJECTED",
  );
}

function ItemRow({
  item,
  checked,
  onToggle,
}: {
  item: PaymentCenterItem;
  checked: boolean;
  onToggle: (key: string, checked: boolean) => void;
}) {
  return (
    <div className="grid gap-3 border-t border-line/70 px-4 py-3 text-sm first:border-t-0 lg:grid-cols-[30px_0.9fr_1fr_0.8fr_0.8fr_0.8fr] lg:items-center">
      <div>
        <input
          checked={checked}
          className="h-4 w-4 rounded border-line accent-foreground disabled:opacity-40"
          disabled={!item.selectable}
          onChange={(event) => onToggle(item.key, event.target.checked)}
          type="checkbox"
        />
      </div>
      <div>
        <p className="font-semibold text-foreground">{formatDate(item.date)}</p>
        <p className="mt-1 text-xs text-muted">{itemTypeLabel(item.type)}</p>
      </div>
      <div className="min-w-0">
        <p className="font-semibold text-foreground">{item.label}</p>
        <p className="mt-1 break-words text-xs leading-5 text-muted">{item.description}</p>
      </div>
      <div>
        <p className="font-semibold text-foreground">{item.brandLabel}</p>
        {item.telegramStatus ? <p className="mt-1 text-xs text-muted">Telegram: {item.telegramStatus}</p> : null}
      </div>
      <div>
        {item.type === "OVERTIME" ? (
          <>
            <p className="font-semibold text-foreground">{formatMinutes(item.overtimeMinutes)}</p>
            <p className="mt-1 text-xs text-muted">{item.timeRange}</p>
          </>
        ) : (
          <>
            <p className="font-semibold text-foreground">
              {item.quantity ? `${item.quantity} item` : "-"}
            </p>
            <p className="mt-1 text-xs text-muted">
              {item.unitRate ? `${formatCurrency(item.unitRate)} / unit` : item.approvalStatus}
            </p>
          </>
        )}
      </div>
      <div className="lg:text-right">
        <p className="font-bold text-foreground">{formatCurrency(item.amount)}</p>
        <p className="mt-1 text-xs text-muted">
          {item.selectable ? "Siap dibayar" : item.disabledReason}
        </p>
        {item.receiptId ? (
          <Link className="mt-1 inline-flex text-xs font-semibold text-accent" href={`/api/payment-receipts/${item.receiptId}/pdf`}>
            {item.receiptNumber ?? "Unduh PDF"}
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function DetailSection({
  title,
  items,
  selectedKeys,
  onToggle,
}: {
  title: string;
  items: PaymentCenterItem[];
  selectedKeys: Set<string>;
  onToggle: (key: string, checked: boolean) => void;
}) {
  return (
    <details className="rounded-[20px] border border-line bg-white" open>
      <summary className="button-press flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3">
        <span className="font-semibold text-foreground">{title}</span>
        <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-muted">
          {items.length} item
        </span>
      </summary>
      {items.length > 0 ? (
        <div>
          {items.map((item) => (
            <ItemRow
              checked={selectedKeys.has(item.key)}
              item={item}
              key={item.key}
              onToggle={onToggle}
            />
          ))}
        </div>
      ) : (
        <p className="border-t border-line/70 px-4 py-4 text-sm text-muted">Tidak ada data pada kategori ini.</p>
      )}
    </details>
  );
}

function EmployeeCard({
  group,
  active,
  onSelect,
  selectedKeys,
  onToggle,
}: {
  group: PaymentCenterEmployeeGroup;
  active: boolean;
  onSelect: (employeeId: string) => void;
  selectedKeys: Set<string>;
  onToggle: (key: string, checked: boolean) => void;
}) {
  return (
    <article
      className={`rounded-[24px] border p-4 transition ${
        active
          ? "border-success/25 bg-success/10 shadow-[0_16px_32px_rgba(22,101,52,0.10)]"
          : "border-line bg-surface hover:border-success/20 hover:bg-white"
      }`}
    >
      <button
        className="w-full rounded-[18px] text-left focus:outline-none focus:ring-2 focus:ring-success/25"
        onClick={() => onSelect(group.employeeId)}
        type="button"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-lg font-bold text-foreground">{group.employeeName}</p>
            <p className="mt-1 text-sm text-muted">{group.employeeEmail}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <PaymentStatusBadge label={group.statusLabel} tone={group.statusTone} />
            <span className="inline-flex w-fit items-center justify-center rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-foreground">
              {active ? "Detail terbuka" : "Buka detail"}
            </span>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryLine
            label="Reimburst"
            value={`${group.reimbursement.count} item - ${formatCurrency(group.reimbursement.total)}`}
          />
          <SummaryLine
            label="Add-On"
            value={`${group.addon.count} item - ${formatCurrency(group.addon.total)}`}
          />
          <SummaryLine
            label="Lembur"
            value={`${group.overtime.count} item - ${formatMinutes(group.overtime.minutes)}`}
          />
          <SummaryLine label="Total transfer" value={formatCurrency(group.totalTransfer)} />
        </div>
      </button>

      {active ? (
        <div className="mt-4 space-y-3 border-t border-line/80 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {group.selectableItemCount} item siap dibayar. Item bermasalah tidak dapat dipilih.
            </p>
            <button
              className="button-press inline-flex h-10 items-center justify-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-foreground"
              onClick={() => {
                group.selectedDefaultItemKeys.forEach((key) => onToggle(key, true));
              }}
              type="button"
            >
              Pilih Semua yang Siap Dibayar
            </button>
          </div>
          <DetailSection
            items={group.reimbursement.items}
            onToggle={onToggle}
            selectedKeys={selectedKeys}
            title="Rincian Reimburst"
          />
          <DetailSection
            items={group.addon.items}
            onToggle={onToggle}
            selectedKeys={selectedKeys}
            title="Rincian Add-On"
          />
          <DetailSection
            items={group.overtime.items}
            onToggle={onToggle}
            selectedKeys={selectedKeys}
            title="Rincian Lembur"
          />
        </div>
      ) : null}
    </article>
  );
}

function FilterForm({ data }: { data: PaymentCenterData }) {
  return (
    <form action="/payments" className="rounded-[24px] border border-line bg-surface p-4 md:p-5">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <label className="grid gap-2 text-sm font-semibold text-foreground">
          Preset
          <select className="h-11 rounded-2xl border border-line bg-white px-4 text-sm" defaultValue={data.filters.preset} name="preset">
            <option value="this-week">Minggu Ini</option>
            <option value="last-week">Minggu Lalu</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        <label className="grid gap-2 text-sm font-semibold text-foreground">
          Tanggal awal
          <input className="h-11 rounded-2xl border border-line bg-white px-4 text-sm" defaultValue={data.filters.startDate} name="start" type="date" />
        </label>
        <label className="grid gap-2 text-sm font-semibold text-foreground">
          Tanggal akhir
          <input className="h-11 rounded-2xl border border-line bg-white px-4 text-sm" defaultValue={data.filters.endDate} name="end" type="date" />
        </label>
        <label className="grid gap-2 text-sm font-semibold text-foreground">
          Karyawan
          <select className="h-11 rounded-2xl border border-line bg-white px-4 text-sm" defaultValue={data.filters.employeeId} name="employee">
            <option value="">Semua karyawan</option>
            {data.employeeOptions.map((employee) => (
              <option key={employee.id} value={employee.id}>{employee.name}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-semibold text-foreground">
          Brand
          <select className="h-11 rounded-2xl border border-line bg-white px-4 text-sm" defaultValue={data.filters.brand} name="brand">
            <option value="ALL">Semua brand</option>
            {data.brandOptions.map((brand) => (
              <option key={brand.value} value={brand.value}>{brand.label}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-semibold text-foreground">
          Status kesiapan
          <select className="h-11 rounded-2xl border border-line bg-white px-4 text-sm" defaultValue={data.filters.status} name="status">
            <option value="PROCESS">Perlu Diproses</option>
            <option value="READY">Siap Dibayar</option>
            <option value="PAID">Sudah Dibayar</option>
            <option value="ISSUE">Bermasalah</option>
            <option value="CANCELED">Ditolak/Dibatalkan</option>
          </select>
        </label>
        <label className="grid gap-2 text-sm font-semibold text-foreground md:col-span-2">
          Cari nama karyawan
          <input className="h-11 rounded-2xl border border-line bg-white px-4 text-sm" defaultValue={data.filters.search} name="q" placeholder="Contoh: Ilham" />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm leading-6 text-muted">
          Menampilkan seluruh Add-On, Reimburst, dan Lembur yang valid pada periode terpilih.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="button-press inline-flex h-11 items-center justify-center rounded-full bg-foreground px-5 text-sm font-semibold text-white" type="submit">
            Terapkan filter
          </button>
          <Link className="button-press inline-flex h-11 items-center justify-center rounded-full border border-line bg-white px-5 text-sm font-semibold text-foreground" href="/payments">
            Reset Filter
          </Link>
        </div>
      </div>
    </form>
  );
}

export function PaymentCenterPanel({ data }: PaymentCenterPanelProps) {
  const firstReadyGroup = data.groups.find((group) => group.selectableItemCount > 0);
  const [activeEmployeeId, setActiveEmployeeId] = useState(
    data.filters.employeeId || firstReadyGroup?.employeeId || data.groups[0]?.employeeId || "",
  );
  const activeGroup = data.groups.find((group) => group.employeeId === activeEmployeeId) ?? null;
  const activeIssueItems = useMemo(
    () => (activeGroup ? issueItemsForGroup(activeGroup) : []),
    [activeGroup],
  );
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(
    () => new Set(activeGroup?.selectedDefaultItemKeys ?? []),
  );
  const [isPreviewOpen, setPreviewOpen] = useState(false);
  const defaultTransferDate = formatDateInput(new Date());
  const selectedItems = useMemo(() => {
    if (!activeGroup) return [];
    return [
      ...activeGroup.reimbursement.items,
      ...activeGroup.addon.items,
      ...activeGroup.overtime.items,
    ].filter((item) => selectedKeys.has(item.key) && item.selectable);
  }, [activeGroup, selectedKeys]);
  const selectedTotal = selectedItems.reduce((sum, item) => sum + item.amount, 0);
  const selectedBrandTotals = useMemo(() => {
    const totals = new Map<string, number>();
    selectedItems.forEach((item) => {
      totals.set(item.brandLabel, (totals.get(item.brandLabel) ?? 0) + item.amount);
    });
    return Array.from(totals.entries()).map(([brandLabel, amount]) => ({ brandLabel, amount }));
  }, [selectedItems]);
  const visiblePaidReceipts = useMemo(
    () => data.paidReceipts.filter((receipt) => receipt.employeeId === activeEmployeeId).slice(0, 2),
    [activeEmployeeId, data.paidReceipts],
  );
  const returnSearch = typeof window === "undefined" ? "" : window.location.search.slice(1);
  const disabledReason = !activeGroup
    ? "Pilih satu karyawan dari daftar untuk melihat ringkasan pembayaran."
    : selectedItems.length === 0
      ? "Pilih minimal satu item yang siap dibayar."
      : selectedBrandTotals.reduce((sum, item) => sum + item.amount, 0) !== selectedTotal
        ? "Total per brand tidak sama dengan total transfer."
        : "";

  function selectEmployee(employeeId: string) {
    const group = data.groups.find((item) => item.employeeId === employeeId);
    setActiveEmployeeId(employeeId);
    setSelectedKeys(new Set(group?.selectedDefaultItemKeys ?? []));
  }

  function toggleItem(key: string, checked: boolean) {
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(key);
      } else {
        next.delete(key);
      }
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <FilterForm data={data} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard description="Karyawan dengan tagihan pada filter ini." icon={UsersRound} label="Karyawan" value={`${data.stats.employeeCount}`} />
        <StatCard description="Tidak punya masalah pada item aktif." icon={CheckCircle2} label="Siap dibayar" value={`${data.stats.readyEmployeeCount}`} />
        <StatCard description="Total item Reimburst siap bayar." icon={ReceiptText} label="Reimburst" value={formatCurrency(data.stats.reimbursementUnpaidTotal)} />
        <StatCard description="Total item Add-On siap bayar." icon={WalletCards} label="Add-On" value={formatCurrency(data.stats.addonUnpaidTotal)} />
        <StatCard description="Nominal lembur approved siap bayar." icon={Clock3} label="Lembur" value={formatCurrency(data.stats.approvedOvertimeTotal)} />
        <StatCard description={`${data.stats.processedEmployeeCount} tanda terima dalam periode terkait.`} icon={Banknote} label="Transfer sementara" value={formatCurrency(data.stats.temporaryTransferTotal)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,0.68fr)_minmax(320px,0.32fr)] xl:items-start">
        <section className="space-y-3">
          <div className="rounded-[24px] border border-line bg-white p-4">
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-lg font-bold text-foreground">Daftar pembayaran karyawan</p>
                <p className="mt-1 text-sm text-muted">
                  {data.stats.processedEmployeeCount} dari {Math.max(data.stats.employeeCount, data.stats.processedEmployeeCount)} karyawan sudah diproses pada periode terkait.
                </p>
              </div>
              <p className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-muted">
                {data.periodLabel}
              </p>
            </div>
          </div>

          {data.groups.length > 0 ? (
            data.groups.map((group) => (
              <EmployeeCard
                active={group.employeeId === activeEmployeeId}
                group={group}
                key={group.employeeId}
                onSelect={selectEmployee}
                onToggle={toggleItem}
                selectedKeys={selectedKeys}
              />
            ))
          ) : (
            <div className="rounded-[24px] border border-dashed border-line bg-surface px-5 py-8 text-center">
              <p className="text-lg font-semibold text-foreground">Belum ada tagihan pada filter ini</p>
              <p className="mt-2 text-sm text-muted">Ubah periode, status, brand, atau karyawan untuk melihat data lain.</p>
            </div>
          )}
        </section>

        <aside className="space-y-3 xl:sticky xl:top-4">
          <article className="rounded-[24px] border border-line bg-white p-4 shadow-[0_18px_40px_rgba(31,54,76,0.06)] md:p-5">
            {activeGroup ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold text-foreground">Ringkasan Pembayaran Periode</p>
                    <p className="mt-1 text-sm text-muted">{activeGroup.employeeName}</p>
                  </div>
                  <PaymentStatusBadge label={activeGroup.statusLabel} tone={activeGroup.statusTone} />
                </div>
                <div className="mt-4 rounded-[20px] border border-accent/15 bg-accent/5 p-4">
                  <SummaryLine label="Periode" value={data.periodLabel} />
                  <SummaryLine label="Item terpilih" value={`${selectedItems.length} item`} />
                  <SummaryLine label="Total Reimburst" value={formatCurrency(selectedItems.filter((item) => item.type === "REIMBURSEMENT").reduce((sum, item) => sum + item.amount, 0))} />
                  <SummaryLine label="Total Add-On" value={formatCurrency(selectedItems.filter((item) => item.type === "ADD_ON").reduce((sum, item) => sum + item.amount, 0))} />
                  <SummaryLine label="Durasi lembur" value={formatMinutes(selectedItems.filter((item) => item.type === "OVERTIME").reduce((sum, item) => sum + (item.overtimeMinutes ?? 0), 0))} />
                  <SummaryLine label="Nominal lembur" value={formatCurrency(selectedItems.filter((item) => item.type === "OVERTIME").reduce((sum, item) => sum + item.amount, 0))} />
                  <div className="mt-2 rounded-2xl bg-foreground px-4 py-3 text-white">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm font-semibold text-white/75">Total transfer</span>
                      <span className="text-right text-lg font-extrabold tracking-[-0.03em]">{formatCurrency(selectedTotal)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-[20px] border border-line bg-surface p-4">
                  <p className="text-sm font-semibold text-foreground">Rincian biaya per brand</p>
                  <div className="mt-2">
                    {selectedBrandTotals.length > 0 ? (
                      selectedBrandTotals.map((item) => (
                        <SummaryLine key={item.brandLabel} label={item.brandLabel} value={formatCurrency(item.amount)} />
                      ))
                    ) : (
                      <p className="text-sm text-muted">Belum ada item dipilih.</p>
                    )}
                  </div>
                </div>

                {activeGroup.issueCount > 0 ? (
                  <div className="mt-4 rounded-[20px] border border-warning/15 bg-warning/10 p-4 text-sm leading-6 text-warning">
                    <p className="font-semibold">{activeGroup.issueCount} item belum bisa diproses.</p>
                    {activeIssueItems.length > 0 ? (
                      <div className="mt-2 space-y-2">
                        {activeIssueItems.map((item) => (
                          <div className="rounded-2xl border border-warning/15 bg-white/70 px-3 py-2" key={item.key}>
                            <p className="font-semibold text-foreground">
                              {formatDate(item.date)} - {itemTypeLabel(item.type)}
                            </p>
                            <p className="mt-1 text-xs leading-5 text-warning">{item.disabledReason}</p>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <Link className="mt-3 inline-flex font-semibold text-warning underline underline-offset-4" href={OVERTIME_REVIEW_HREF}>
                      Buka verifikasi lembur
                    </Link>
                  </div>
                ) : null}

                <form action={createWeeklyPaymentReceiptAction} className="mt-4 grid gap-3">
                  <input name="returnSearch" type="hidden" value={returnSearch} />
                  <input name="employeeId" type="hidden" value={activeGroup.employeeId} />
                  <input name="periodStart" type="hidden" value={data.filters.startDate} />
                  <input name="periodEnd" type="hidden" value={data.filters.endDate} />
                  {selectedItems.map((item) => (
                    <input key={item.key} name="selectedItemKey" type="hidden" value={item.key} />
                  ))}
                  <label className="grid gap-2 text-sm font-semibold text-foreground">
                    Tanggal transfer
                    <input className="h-11 rounded-2xl border border-line bg-white px-4 text-sm" defaultValue={defaultTransferDate} name="transferDate" required type="date" />
                  </label>
                  <label className="grid gap-2 text-sm font-semibold text-foreground">
                    Metode pembayaran
                    <input className="h-11 rounded-2xl border border-line bg-white px-4 text-sm" defaultValue="Transfer Bank" name="paymentMethod" required />
                  </label>
                  <label className="grid gap-2 text-sm font-semibold text-foreground">
                    Nomor referensi
                    <input className="h-11 rounded-2xl border border-line bg-white px-4 text-sm" name="referenceNumber" placeholder="Opsional" />
                  </label>
                  <label className="grid gap-2 text-sm font-semibold text-foreground">
                    Catatan pembayaran
                    <textarea className="min-h-24 rounded-2xl border border-line bg-white px-4 py-3 text-sm" name="paymentNote" placeholder="Opsional" />
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      className="button-press inline-flex min-h-12 w-full items-center justify-center rounded-full border border-pink-200 bg-pink-50 px-5 py-3 text-center text-sm font-semibold leading-5 text-pink-700 transition hover:bg-pink-100 focus:outline-none focus:ring-2 focus:ring-pink-200 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={selectedItems.length === 0}
                      onClick={() => setPreviewOpen(true)}
                      type="button"
                    >
                      Pratinjau Tanda Terima
                    </button>
                    <PaymentSubmitButton disabled={!!disabledReason} />
                  </div>
                  {disabledReason ? <p className="text-xs leading-5 text-warning">{disabledReason}</p> : null}
                </form>
              </>
            ) : (
              <div className="rounded-[20px] border border-dashed border-line bg-surface p-5 text-center">
                <p className="text-lg font-semibold text-foreground">Pilih satu karyawan</p>
                <p className="mt-2 text-sm leading-6 text-muted">Pilih satu karyawan dari daftar untuk melihat ringkasan pembayaran.</p>
              </div>
            )}
          </article>

          {visiblePaidReceipts.length > 0 ? (
            <article className="rounded-[24px] border border-line bg-white p-4 md:p-5">
              <p className="text-lg font-bold text-foreground">Riwayat pembayaran terakhir</p>
              <div className="mt-3 space-y-2">
                {visiblePaidReceipts.map((receipt) => (
                  <div className="rounded-[18px] border border-line bg-surface p-3 text-sm" key={receipt.id}>
                    <p className="font-semibold text-foreground">{receipt.receiptNumber}</p>
                    <p className="mt-1 text-muted">{receipt.employeeName} - {formatCurrency(receipt.totalTransfer)}</p>
                    <p className="mt-1 text-xs text-muted">Transfer {formatDate(receipt.transferDate)} oleh {receipt.confirmedByName}</p>
                    <Link className="mt-2 inline-flex font-semibold text-accent" href={`/api/payment-receipts/${receipt.id}/pdf`}>
                      Unduh PDF
                    </Link>
                  </div>
                ))}
              </div>
            </article>
          ) : null}
        </aside>
      </div>

      {isPreviewOpen && activeGroup ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/35 p-4">
          <div className="max-h-[86vh] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-line bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xl font-bold text-foreground">Pratinjau Tanda Terima</p>
                <p className="mt-1 text-sm text-muted">{activeGroup.employeeName} - {data.periodLabel}</p>
              </div>
              <button className="button-press rounded-full border border-line px-3 py-1 text-sm font-semibold" onClick={() => setPreviewOpen(false)} type="button">
                Tutup
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {selectedItems.map((item) => (
                <div className="rounded-[18px] border border-line bg-surface p-3 text-sm" key={item.key}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-foreground">{itemTypeLabel(item.type)} - {item.label}</p>
                      <p className="mt-1 text-muted">{formatDate(item.date)} - {item.brandLabel}</p>
                      <p className="mt-1 break-words text-xs leading-5 text-muted">{item.description}</p>
                    </div>
                    <p className="font-bold text-foreground">{formatCurrency(item.amount)}</p>
                  </div>
                </div>
              ))}
              <div className="rounded-[20px] border border-success/15 bg-success/10 p-4">
                <SummaryLine label="Total transfer" value={formatCurrency(selectedTotal)} />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
