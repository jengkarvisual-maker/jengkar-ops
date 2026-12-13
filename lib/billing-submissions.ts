import {
  AddonWorkType,
  BillingBrand,
  BillingSubmissionStatus,
  BillingSubmissionType,
  CancellationReason,
  TelegramDeliveryStatus,
} from "@prisma/client";

import { formatCurrency } from "@/lib/utils";
import type { BillingSubmissionOwnerFilters } from "@/types/billing-submissions";

export const ALL_BILLING_SUBMISSION_FILTER = "ALL" as const;
export const BILLING_STATUS_FILTER_OPTIONS = [
  { value: ALL_BILLING_SUBMISSION_FILTER, label: "Semua" },
  { value: "UNPAID", label: "Belum Dibayar" },
  { value: "PAID", label: "Sudah Dibayar" },
  { value: BillingSubmissionStatus.CANCELED, label: "Dibatalkan" },
] as const;

export const CANCELLATION_REASON_LABELS: Record<CancellationReason, string> = {
  DUPLICATE: "Data ganda",
  WRONG_INPUT: "Salah input",
  INVALID_DATA: "Data tidak valid",
  OTHER: "Lainnya",
};

export const CANCELLATION_REASON_OPTIONS = (
  Object.entries(CANCELLATION_REASON_LABELS) as Array<[CancellationReason, string]>
).map(([value, label]) => ({ value, label }));

export const BILLING_TYPE_LABELS: Record<BillingSubmissionType, string> = {
  REIMBURSEMENT: "Reimburst",
  ADD_ON: "Pekerjaan Add On",
};

export const BILLING_TYPE_OPTIONS = [
  {
    value: BillingSubmissionType.REIMBURSEMENT,
    label: BILLING_TYPE_LABELS.REIMBURSEMENT,
  },
  {
    value: BillingSubmissionType.ADD_ON,
    label: BILLING_TYPE_LABELS.ADD_ON,
  },
] as const;

export const BILLING_BRAND_LABELS: Record<BillingBrand, string> = {
  THEPHOTOWORKS: "thephotoworks",
  PHOTOHOMESTUDIO: "photohomestudio",
  BLISS_BY_PUY: "Bliss by Puy",
  JENGKAR_VISUAL: "Jengkar Visual",
  JENGKAR_MEDIA: "Jengkar Media",
  WAJU_ATTIRE: "Waju Attire",
  RUMAH_DAMPIT: "Rumah Dampit",
  RUMAH_JENGKAR_INTERNAL: "Rumah Jengkar / Internal",
  LINTAS_BRAND: "Lintas Brand",
};

export const BILLING_BRAND_OPTIONS = (
  Object.entries(BILLING_BRAND_LABELS) as Array<[BillingBrand, string]>
).map(([value, label]) => ({
  value,
  label,
}));

export const ADDON_WORK_TYPE_CONFIG: Record<
  AddonWorkType,
  {
    label: string;
    rate: number;
    unit: "konten" | "assist" | "project" | "hari" | "meeting";
  }
> = {
  TAKE_CONTENT: {
    label: "Take Konten",
    rate: 15_000,
    unit: "konten",
  },
  EDIT_CONTENT: {
    label: "Edit Konten",
    rate: 15_000,
    unit: "konten",
  },
  TALENT_CONTENT: {
    label: "Talent Konten",
    rate: 25_000,
    unit: "konten",
  },
  ASSIST_MAKEUP_WEDDING: {
    label: "Assist Makeup Wedding",
    rate: 100_000,
    unit: "assist",
  },
  ASSIST_MAKEUP_OTHER: {
    label: "Assist Makeup Engagement, Party dll",
    rate: 50_000,
    unit: "assist",
  },
  MAKEUP_BY_TEAM: {
    label: "Makeup by Team",
    rate: 100_000,
    unit: "project",
  },
  PHOTO_TPW: {
    label: "Motret TPW",
    rate: 100_000,
    unit: "hari",
  },
  PHOTO_PHS: {
    label: "Motret PHS",
    rate: 100_000,
    unit: "hari",
  },
  PHOTO_JV: {
    label: "Motret JV",
    rate: 100_000,
    unit: "hari",
  },
  MEETING: {
    label: "Meeting",
    rate: 15_000,
    unit: "meeting",
  },
};

export const ADDON_WORK_TYPE_OPTIONS = (
  Object.entries(ADDON_WORK_TYPE_CONFIG) as Array<
    [
      AddonWorkType,
      {
        label: string;
        rate: number;
        unit: "konten" | "assist" | "project" | "hari" | "meeting";
      },
    ]
  >
).map(([value, config]) => ({
  value,
  label: config.label,
  rate: config.rate,
  unit: config.unit,
}));

export const TELEGRAM_DELIVERY_STATUS_LABELS: Record<TelegramDeliveryStatus, string> = {
  PENDING: "Menunggu",
  SENT: "Terkirim",
  FAILED: "Gagal",
};

export function getBillingTypeLabel(type: BillingSubmissionType) {
  return BILLING_TYPE_LABELS[type];
}

export function getBillingBrandLabel(brand: BillingBrand) {
  return BILLING_BRAND_LABELS[brand];
}

export function getAddonWorkTypeLabel(type: AddonWorkType) {
  return ADDON_WORK_TYPE_CONFIG[type].label;
}

export function getAddonWorkUnit(type: AddonWorkType) {
  return ADDON_WORK_TYPE_CONFIG[type].unit;
}

export function getAddonWorkRate(type: AddonWorkType) {
  return ADDON_WORK_TYPE_CONFIG[type].rate;
}

export function calculateAddonSubmissionTotal(type: AddonWorkType, quantity: number) {
  return getAddonWorkRate(type) * quantity;
}

export function isBillingSubmissionType(value: string): value is BillingSubmissionType {
  return value === BillingSubmissionType.REIMBURSEMENT || value === BillingSubmissionType.ADD_ON;
}

export function isBillingSubmissionTypeFilter(
  value: string,
): value is BillingSubmissionType | typeof ALL_BILLING_SUBMISSION_FILTER {
  return value === ALL_BILLING_SUBMISSION_FILTER || isBillingSubmissionType(value);
}

export function isBillingBrand(value: string): value is BillingBrand {
  return Object.prototype.hasOwnProperty.call(BILLING_BRAND_LABELS, value);
}

export function isBillingBrandFilter(
  value: string,
): value is BillingBrand | typeof ALL_BILLING_SUBMISSION_FILTER {
  return value === ALL_BILLING_SUBMISSION_FILTER || isBillingBrand(value);
}

export function isAddonWorkType(value: string): value is AddonWorkType {
  return Object.prototype.hasOwnProperty.call(ADDON_WORK_TYPE_CONFIG, value);
}

export function getTelegramDeliveryStatusLabel(status: TelegramDeliveryStatus) {
  return TELEGRAM_DELIVERY_STATUS_LABELS[status];
}

export function getCancellationReasonLabel(reason: CancellationReason | null | undefined) {
  return reason ? CANCELLATION_REASON_LABELS[reason] : "-";
}

export function getBillingStatusLabel(input: {
  status?: BillingSubmissionStatus | null;
  isPaid: boolean;
}) {
  if (input.status === BillingSubmissionStatus.CANCELED) {
    return "Dibatalkan";
  }

  return input.isPaid ? "Sudah Dibayar" : "Belum Dibayar";
}

export function buildBillingSubmissionExportHref(filters: BillingSubmissionOwnerFilters) {
  const params = new URLSearchParams();

  if (filters.billingType !== ALL_BILLING_SUBMISSION_FILTER) {
    params.set("filterType", filters.billingType);
  }

  if (filters.userId) {
    params.set("filterUserId", filters.userId);
  }

  if (filters.brand !== ALL_BILLING_SUBMISSION_FILTER) {
    params.set("filterBrand", filters.brand);
  }

  if (filters.status !== ALL_BILLING_SUBMISSION_FILTER) {
    params.set("filterStatus", filters.status);
  }

  if (filters.startDate) {
    params.set("filterStartDate", filters.startDate);
  }

  if (filters.endDate) {
    params.set("filterEndDate", filters.endDate);
  }

  const query = params.toString();
  return query ? `/api/reimburst-addon/export?${query}` : "/api/reimburst-addon/export";
}

function formatTelegramDate(value: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(value);
}

function formatTelegramDateTime(value: Date) {
  return `${new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(value)}, ${new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(value)} WIB`;
}

export function buildReimbursementTelegramMessage(input: {
  name: string;
  transactionDate: Date;
  reimbursementAmount: number;
  brand: BillingBrand;
  description: string;
  submittedAt: Date;
}) {
  return [
    "💸 REIMBURST BARU",
    "",
    `Nama: ${input.name}`,
    `Tanggal: ${formatTelegramDate(input.transactionDate)}`,
    `Nominal: ${formatCurrency(input.reimbursementAmount)}`,
    `Keperluan Brand: ${getBillingBrandLabel(input.brand)}`,
    "",
    "Keterangan:",
    input.description,
    "",
    `Submitted: ${formatTelegramDateTime(input.submittedAt)}`,
  ].join("\n");
}

export function buildAddonTelegramMessage(input: {
  name: string;
  transactionDate: Date;
  brand: BillingBrand;
  addonType: AddonWorkType;
  quantity: number;
  submittedAt: Date;
  description: string;
}) {
  const unit = getAddonWorkUnit(input.addonType);
  const rate = getAddonWorkRate(input.addonType);
  const total = calculateAddonSubmissionTotal(input.addonType, input.quantity);

  return [
    "➕ PEKERJAAN ADD ON BARU",
    "",
    `Nama: ${input.name}`,
    `Tanggal: ${formatTelegramDate(input.transactionDate)}`,
    `Keperluan Brand: ${getBillingBrandLabel(input.brand)}`,
    "",
    "Pekerjaan:",
    getAddonWorkTypeLabel(input.addonType),
    "",
    "Jumlah:",
    `${input.quantity} ${unit}`,
    "",
    "Harga:",
    `${formatCurrency(rate)} / ${unit}`,
    "",
    "Total:",
    formatCurrency(total),
    "",
    "Keterangan:",
    input.description,
    "",
    `Submitted: ${formatTelegramDateTime(input.submittedAt)}`,
  ].join("\n");
}

export function buildBillingCancellationTelegramMessage(input: {
  name: string;
  billingType: BillingSubmissionType;
  transactionDate: Date;
  brand: BillingBrand;
  amount: number;
  reason: CancellationReason;
  note: string;
  canceledByName: string;
  canceledAt: Date;
}) {
  return [
    "❌ DATA TAGIHAN DIBATALKAN",
    "",
    `Nama: ${input.name}`,
    `Jenis: ${getBillingTypeLabel(input.billingType)}`,
    `Tanggal: ${formatTelegramDate(input.transactionDate)}`,
    `Brand: ${getBillingBrandLabel(input.brand)}`,
    `Nominal: ${formatCurrency(input.amount)}`,
    `Alasan: ${getCancellationReasonLabel(input.reason)}`,
    "",
    "Keterangan:",
    input.note,
    "",
    `Dibatalkan oleh: ${input.canceledByName}`,
    `Waktu: ${formatTelegramDateTime(input.canceledAt)}`,
  ].join("\n");
}

function getTelegramConfig() {
  return {
    botToken: process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "",
    reimburstAddonChatId: process.env.TELEGRAM_REIMBURST_ADDON_CHAT_ID?.trim() ?? "",
  };
}

export async function sendBillingSubmissionTelegram(text: string) {
  const config = getTelegramConfig();

  if (!config.botToken || !config.reimburstAddonChatId) {
    return {
      ok: false as const,
      errorMessage: "Konfigurasi Telegram belum lengkap.",
    };
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${config.botToken}/sendMessage`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: config.reimburstAddonChatId,
        text,
        disable_web_page_preview: true,
      }),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as
        | { description?: string }
        | null;
      return {
        ok: false as const,
        errorMessage: payload?.description ?? `Telegram error ${response.status}.`,
      };
    }

    return {
      ok: true as const,
      errorMessage: null,
    };
  } catch (error) {
    return {
      ok: false as const,
      errorMessage:
        error instanceof Error ? error.message : "Request Telegram gagal dijalankan.",
    };
  }
}
