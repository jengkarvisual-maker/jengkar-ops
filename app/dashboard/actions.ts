"use server";

import {
  AddonType,
  AttendanceAuditSource,
  AttendanceOvertimeStatus,
  AttendanceStatus,
  BillingBrand,
  CancellationReason,
  CommunicationChannel,
  MarketingActivityResult,
  MarketingActivityType,
  PayScheme,
  Prisma,
  ProspectCategory,
  ProspectStatus,
  SalesActivityType,
  SalesMarketingManagerAttachmentKind,
  SalesMarketingManagerAttachmentStatus,
  SalesMarketingManagerKpiCategory,
  SalesMarketingManagerPaymentStatus,
  SalesMarketingManagerReportStatus,
  SalesMarketingReportStatus,
  SalesTransactionStatus,
  StopCardStatus,
  UserRole,
} from "@prisma/client";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";

import { canManageFinance, canManageProgress, canManageWorklist, requireAuthenticatedUser } from "@/lib/auth";
import { isBillingBrand } from "@/lib/billing-submissions";
import { isValidPaidDayUnits } from "@/lib/compensation";
import {
  buildAttendanceV2CheckInData,
  buildAttendanceV2CheckOutData,
  buildRequestedCheckoutAt,
  reviewAttendanceOvertimeDirect,
  reviewAttendanceCorrectionRequest,
  submitAttendanceCorrectionRequest,
} from "@/lib/attendance-review";
import {
  getAttendanceRuleConfig,
  isAttendanceRuleV2ActiveForDate,
} from "@/lib/attendance-v2";
import { uploadSalesMarketingEvidence, uploadSalesMarketingManagerFile, type DriveEvidenceUpload } from "@/lib/google-drive";
import { isKnownJobName } from "@/lib/job-catalog";
import { syncAllKpisForMonth, syncUserKpisForDates } from "@/lib/kpi";
import { createPaymentReceipt } from "@/lib/payment-receipts";
import { prisma } from "@/lib/prisma";
import { hasSalesMarketingAccess, isDriveUrl } from "@/lib/sales-marketing";
import {
  DEFAULT_SALES_MARKETING_MANAGER_ASSIGNMENTS,
  MANAGER_KPI_TARGETS,
  calculateDailyMarketingScore,
  categoryDriveFolder,
  getActiveManagerAssignmentForUser,
  isDateBeforeActivation,
  validateSalesDealPayment,
} from "@/lib/sales-marketing-kpi";
import { buildActiveKaryawanWhere, hasUserArchivingColumns } from "@/lib/user-archiving";
import { getWorkdayOverrideForDate, resolveWorkdaySchedule } from "@/lib/workday-overrides";
import {
  calculateBonusPool,
  formatDateInput,
  getAppDateParts,
  parseDateInput,
  resolveAttendanceStatus,
  startOfDay,
} from "@/lib/utils";

type FeedbackType = "success" | "error";
type DashboardTab = "daily" | "addon" | "kpi" | "slip" | "sales-marketing";
type EmployeeDashboardTab = "progress" | "overtime" | "sales-marketing";
const OPS_DASHBOARD_TAG = "ops-dashboard";
const OVERTIME_RATE_PER_HOUR = 10_500;

export type HideCompletedProgressResult =
  | {
      ok: true;
      progressId: string;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

export type HideAllCompletedProgressResult =
  | {
      ok: true;
      count: number;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

export type ManagerProgressMutationRow = {
  id: string;
  pekerjaan: string;
  detail: string | null;
  userId: string;
  name: string;
  targetSelesai: string | null;
  tanggalMulai: string | null;
  tanggalSelesai: string | null;
  tanggalRevisi: string | null;
  revisiDone: string | null;
  closing: boolean;
  isDone: boolean;
  canceledAt: string | null;
  createdAt: string;
};

export type UpdateManagerProgressInlineResult =
  | {
      ok: true;
      row: ManagerProgressMutationRow;
      movedToCompleted: boolean;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

export type CloseProgressInlineResult =
  | {
      ok: true;
      row: ManagerProgressMutationRow;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

export type EmployeeAddonMutationRow = {
  id: string;
  userId: string;
  name: string;
  addonDate: string;
  addonType: AddonType;
  addonTypeLabel: string;
  addonQuantity: number;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SaveEmployeeAddonResult =
  | {
      ok: true;
      row: EmployeeAddonMutationRow;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

function refreshDashboard() {
  revalidateTag(OPS_DASHBOARD_TAG, "max");
  revalidatePath("/dashboard");
}

function toIsoDateValue(value: Date | string | null | undefined) {
  if (!value) {
    return null;
  }

  if (typeof value === "string") {
    return value;
  }

  return value.toISOString();
}

function serializeManagerProgressRow(row: {
  id: string;
  pekerjaan: string;
  detail: string | null;
  userId: string;
  targetSelesai: Date | null;
  tanggalMulai: Date | null;
  tanggalSelesai: Date | null;
  tanggalRevisi: Date | null;
  revisiDone: Date | null;
  closing: boolean;
  isDone: boolean;
  canceledAt: Date | null;
  createdAt: Date;
  user: {
    name: string;
  };
}): ManagerProgressMutationRow {
  return {
    id: row.id,
    pekerjaan: row.pekerjaan,
    detail: row.detail,
    userId: row.userId,
    name: row.user.name,
    targetSelesai: toIsoDateValue(row.targetSelesai),
    tanggalMulai: toIsoDateValue(row.tanggalMulai),
    tanggalSelesai: toIsoDateValue(row.tanggalSelesai),
    tanggalRevisi: toIsoDateValue(row.tanggalRevisi),
    revisiDone: toIsoDateValue(row.revisiDone),
    closing: row.closing,
    isDone: row.isDone,
    canceledAt: toIsoDateValue(row.canceledAt),
    createdAt: toIsoDateValue(row.createdAt) ?? new Date().toISOString(),
  };
}

function parseDashboardTabValue(value: FormDataEntryValue | null | undefined): DashboardTab | null {
  const normalized = String(value ?? "").trim();
  return normalized === "addon" || normalized === "kpi" || normalized === "slip" || normalized === "sales-marketing"
    ? normalized
    : normalized === "daily"
      ? normalized
      : null;
}

function parseEmployeeDashboardTabValue(
  value: FormDataEntryValue | null | undefined,
): EmployeeDashboardTab | null {
  const normalized = String(value ?? "").trim();

  return normalized === "progress" || normalized === "overtime" || normalized === "sales-marketing"
    ? normalized
    : null;
}

function redirectWithDashboardContext(
  type: FeedbackType,
  message: string,
  options?: {
    tab?: DashboardTab | null;
    employeeTab?: EmployeeDashboardTab | null;
    params?: Record<string, string | null | undefined>;
    anchor?: string | null;
  },
): never {
  const params = new URLSearchParams({
    feedbackType: type,
    feedbackMessage: message,
    feedbackAt: Date.now().toString(),
  });

  if (options?.tab) {
    params.set("tab", options.tab);
  }

  if (options?.employeeTab) {
    params.set("employeeTab", options.employeeTab);
  }

  Object.entries(options?.params ?? {}).forEach(([key, value]) => {
    if (value) {
      params.set(key, value);
    }
  });

  redirect(`/dashboard?${params.toString()}${options?.anchor ? `#${options.anchor}` : ""}`);
}

function redirectWithFeedback(type: FeedbackType, message: string, tab?: DashboardTab | null): never {
  return redirectWithDashboardContext(type, message, { tab });
}

function redirectWithFeedbackAtAnchor(
  type: FeedbackType,
  message: string,
  tab: DashboardTab | null | undefined,
  anchor: string,
): never {
  return redirectWithDashboardContext(type, message, { tab, anchor });
}

function parseRequiredString(value: FormDataEntryValue | null, fieldLabel: string) {
  const normalized = String(value ?? "").trim();

  if (!normalized) {
    redirectWithFeedback("error", `${fieldLabel} wajib diisi.`);
  }

  return normalized;
}

function parseJobName(value: FormDataEntryValue | null) {
  const pekerjaan = parseRequiredString(value, "Pekerjaan");

  if (!isKnownJobName(pekerjaan)) {
    redirectWithFeedback("error", "Pilih pekerjaan dari daftar yang tersedia.");
  }

  return pekerjaan;
}

function parseOptionalText(value: FormDataEntryValue | null, fieldLabel: string) {
  const normalized = String(value ?? "").trim();

  if (normalized.length > 1000) {
    redirectWithFeedback("error", `${fieldLabel} maksimal 1000 karakter.`);
  }

  return normalized || null;
}

function parseBoundedRequiredString(
  value: FormDataEntryValue | null,
  fieldLabel: string,
  maxLength: number,
) {
  const normalized = parseRequiredString(value, fieldLabel);

  if (normalized.length > maxLength) {
    redirectWithFeedback("error", `${fieldLabel} maksimal ${maxLength} karakter.`);
  }

  return normalized;
}

function parseStopCardStatus(value: FormDataEntryValue | null) {
  const normalized = String(value ?? "").trim();

  if (!Object.values(StopCardStatus).includes(normalized as StopCardStatus)) {
    redirectWithFeedback("error", "Status STOP CARD belum valid.");
  }

  return normalized as StopCardStatus;
}

function parsePositiveNumber(value: FormDataEntryValue | null, fieldLabel: string) {
  const normalized = String(value ?? "").trim();
  const parsed = Number(normalized);

  if (!normalized || Number.isNaN(parsed) || parsed < 0) {
    redirectWithFeedback("error", `${fieldLabel} harus berupa angka valid.`);
  }

  return parsed;
}

function parseBoundedOptionalString(
  value: FormDataEntryValue | null,
  fieldLabel: string,
  maxLength: number,
  tab?: DashboardTab | null,
) {
  const normalized = String(value ?? "").trim();

  if (normalized.length > maxLength) {
    redirectWithFeedback("error", `${fieldLabel} maksimal ${maxLength} karakter.`, tab);
  }

  return normalized || null;
}

function parseYear(value: FormDataEntryValue | null) {
  const year = parsePositiveNumber(value, "Tahun");

  if (year < 2000 || year > 2100) {
    redirectWithFeedback("error", "Tahun harus berada dalam rentang yang masuk akal.");
  }

  return year;
}

function parseMonthKey(value: FormDataEntryValue | null, fieldLabel: string) {
  const normalized = String(value ?? "").trim();
  const match = /^(\d{4})-(\d{1,2})$/.exec(normalized);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (Number.isNaN(year) || Number.isNaN(month) || year < 2000 || year > 2100 || month < 1 || month > 12) {
    redirectWithFeedback("error", `${fieldLabel} belum valid.`);
  }

  return {
    key: normalized,
    year,
    month,
  };
}

async function ensureAssignableUser(userId: string) {
  const supportsUserArchiving = await hasUserArchivingColumns();
  const targetUser = supportsUserArchiving
    ? await prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          role: true,
          isActive: true,
          name: true,
        },
      })
    : await prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          role: true,
          name: true,
        },
      });

  if (
    !targetUser ||
    targetUser.role !== UserRole.KARYAWAN ||
    ("isActive" in targetUser && !targetUser.isActive)
  ) {
    redirectWithFeedback("error", "Karyawan tujuan tidak ditemukan.");
  }

  return targetUser;
}

function parseEnumValue<T extends string>(
  value: FormDataEntryValue | null,
  allowedValues: readonly T[],
  fieldLabel: string,
  tab: DashboardTab | null,
): T {
  const normalized = String(value ?? "").trim() as T;

  if (!allowedValues.includes(normalized)) {
    redirectWithFeedback("error", `${fieldLabel} belum valid.`, tab);
  }

  return normalized;
}

function parseNonNegativeInteger(value: FormDataEntryValue | null, fieldLabel: string, tab: DashboardTab | null) {
  const normalized = String(value ?? "").trim();
  const parsed = Number(normalized || "0");

  if (!Number.isInteger(parsed) || parsed < 0) {
    redirectWithFeedback("error", `${fieldLabel} harus berupa angka 0 atau lebih.`, tab);
  }

  return parsed;
}

function parsePositiveInteger(value: FormDataEntryValue | null, fieldLabel: string, tab: DashboardTab | null) {
  const parsed = parseNonNegativeInteger(value, fieldLabel, tab);

  if (parsed <= 0) {
    redirectWithFeedback("error", `${fieldLabel} harus lebih dari 0.`, tab);
  }

  return parsed;
}

function parseOptionalDriveUrl(value: FormDataEntryValue | null, fieldLabel: string, tab: DashboardTab | null) {
  const normalized = String(value ?? "").trim();

  if (!normalized) return null;

  if (normalized.length > 500) {
    redirectWithFeedback("error", `${fieldLabel} maksimal 500 karakter.`, tab);
  }

  if (!isDriveUrl(normalized)) {
    redirectWithFeedback("error", `${fieldLabel} wajib berupa link https://drive.google.com/...`, tab);
  }

  return normalized;
}

function readOptionalEvidenceFile(formData: FormData) {
  const file = formData.get("evidenceFile");

  return file instanceof File && file.size > 0 ? file : null;
}

async function uploadOptionalSalesMarketingEvidence(input: {
  brand?: BillingBrand | null;
  date: Date;
  employeeName: string;
  file: File | null;
  title: string;
  tab: DashboardTab | null;
}) {
  const file = input.file;

  if (!file) return null;

  try {
    return await uploadSalesMarketingEvidence({
      ...input,
      file,
    });
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Upload bukti ke Google Drive gagal. Coba lagi.";
    redirectWithFeedback("error", message, input.tab);
  }
}

function parseOptionalTime24(value: FormDataEntryValue | null, fieldLabel: string, tab: DashboardTab | null) {
  const normalized = String(value ?? "").trim();

  if (!normalized) return null;

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(normalized)) {
    redirectWithFeedback("error", `${fieldLabel} wajib memakai format 24 jam, contoh 09:00 atau 17:30.`, tab);
  }

  const minute = Number(normalized.slice(3, 5));

  if (minute !== 0 && minute !== 30) {
    redirectWithFeedback("error", `${fieldLabel} hanya boleh memakai interval 30 menit, contoh 09:00 atau 09:30.`, tab);
  }

  return normalized;
}

async function ensureSalesMarketingActor(tab: DashboardTab | null, employeeTab?: EmployeeDashboardTab | null) {
  const user = await requireAuthenticatedUser();
  const hasAccess = await hasSalesMarketingAccess(user.id, user.role);

  if (!hasAccess) {
    redirectWithDashboardContext("error", "Akses Sales & Marketing belum aktif untuk akun ini.", {
      tab,
      employeeTab,
    });
  }

  return user;
}

async function rejectFrozenSalesMarketingAction(): Promise<never> {
  await requireAuthenticatedUser();
  redirectWithDashboardContext(
    "error",
    "Modul Sales & Marketing lama sedang dibekukan. Data lama tetap tersimpan dan portal baru akan disiapkan terpisah.",
  );
}

async function writeSalesMarketingAudit(
  actorUserId: string,
  targetType: string,
  targetId: string,
  action: string,
  metadata?: Record<string, unknown>,
) {
  await prisma.salesMarketingAuditLog.create({
    data: {
      actorUserId,
      targetType,
      targetId,
      action,
      metadata: metadata as Prisma.InputJsonValue | undefined,
    },
  });
}

async function ensureSalesMarketingManagerAssignment(input: {
  actor: Awaited<ReturnType<typeof requireAuthenticatedUser>>;
  assignmentId?: string | null;
  brand?: BillingBrand | null;
}) {
  const assignment = input.assignmentId
    ? await prisma.salesMarketingManagerAssignment.findUnique({
        where: { id: input.assignmentId },
        include: { user: { select: { id: true, name: true, email: true } } },
      })
    : await getActiveManagerAssignmentForUser(input.actor.id, input.brand);

  if (!assignment || !assignment.isActive) {
    redirectWithFeedback("error", "Assignment manager Sales & Marketing tidak ditemukan atau belum aktif.", "sales-marketing");
  }

  if (input.actor.role !== UserRole.OWNER && assignment.userId !== input.actor.id) {
    redirectWithFeedback("error", "Anda hanya bisa mengelola KPI brand yang menjadi tanggung jawab sendiri.", "sales-marketing");
  }

  return assignment;
}

function readManagerEvidenceFiles(formData: FormData, category: SalesMarketingManagerKpiCategory) {
  return formData
    .getAll(`evidence_${category}`)
    .filter((file): file is File => file instanceof File && file.size > 0);
}

function getManagerActionContext(user: Awaited<ReturnType<typeof requireAuthenticatedUser>>) {
  return {
    employeeTab: user.role === UserRole.KARYAWAN ? "sales-marketing" as const : null,
    tab: user.role === UserRole.OWNER ? "sales-marketing" as const : null,
  };
}

export async function syncSalesMarketingManagerAssignmentsAction() {
  await rejectFrozenSalesMarketingAction();
  const user = await requireAuthenticatedUser();

  if (user.role !== UserRole.OWNER) {
    redirectWithFeedback("error", "Hanya Owner yang bisa menyinkronkan assignment manager.", "sales-marketing");
  }

  const activationDate = parseDateInput(process.env.SALES_MARKETING_MANAGER_KPI_ACTIVATION_DATE ?? "2026-09-01");
  const results: Array<{ email: string; status: string }> = [];

  for (const config of DEFAULT_SALES_MARKETING_MANAGER_ASSIGNMENTS) {
    const existingUser = await prisma.user.findFirst({
      where: {
        role: UserRole.KARYAWAN,
        isActive: true,
        OR: [
          { email: { equals: config.email, mode: Prisma.QueryMode.insensitive } },
          ...config.aliases.map((alias) => ({ name: { contains: alias, mode: Prisma.QueryMode.insensitive } })),
        ],
      },
      select: { id: true, email: true, name: true },
    });

    if (!existingUser) {
      results.push({ email: config.email, status: "USER_NOT_FOUND" });
      continue;
    }

    const assignment = await prisma.salesMarketingManagerAssignment.upsert({
      where: {
        userId_brand: {
          brand: config.brand,
          userId: existingUser.id,
        },
      },
      update: {
        activationDate,
        displayName: config.displayName,
        isActive: true,
      },
      create: {
        activationDate,
        brand: config.brand,
        createdByUserId: user.id,
        displayName: config.displayName,
        userId: existingUser.id,
      },
    });

    await writeSalesMarketingAudit(user.id, "SalesMarketingManagerAssignment", assignment.id, "UPSERT", {
      brand: config.brand,
      email: existingUser.email,
      responsibility: config.responsibility,
    });
    results.push({ email: existingUser.email, status: "UPSERTED" });
  }

  refreshDashboard();
  redirectWithFeedback(
    "success",
    `Assignment manager diproses. Berhasil: ${results.filter((row) => row.status === "UPSERTED").length}, tidak ditemukan: ${results.filter((row) => row.status === "USER_NOT_FOUND").length}.`,
    "sales-marketing",
  );
}

export async function saveSalesMarketingManagerKpiAction(formData: FormData) {
  await rejectFrozenSalesMarketingAction();
  const user = await ensureSalesMarketingActor("sales-marketing", parseEmployeeDashboardTabValue(formData.get("employeeTab")));
  const assignmentId = parseRequiredString(formData.get("assignmentId"), "Assignment manager");
  const reportDate = parseDateInput(formData.get("reportDate"));

  if (!reportDate) {
    redirectWithFeedback("error", "Tanggal KPI Marketing belum valid.", "sales-marketing");
  }

  const assignment = await ensureSalesMarketingManagerAssignment({
    actor: user,
    assignmentId,
  });

  if (isDateBeforeActivation(reportDate, assignment.activationDate ? formatDateInput(assignment.activationDate) : undefined)) {
    redirectWithFeedback("error", "Tanggal ini berada sebelum tanggal aktivasi KPI Manager dan tidak dinilai.", "sales-marketing");
  }

  const note = parseBoundedOptionalString(formData.get("note"), "Catatan laporan", 1200, "sales-marketing");
  const details = MANAGER_KPI_TARGETS.map((target) => ({
    category: target.category,
    targetCount: target.target,
    actualCount: parseNonNegativeInteger(formData.get(`actual_${target.category}`), target.label, "sales-marketing"),
    note: parseBoundedOptionalString(formData.get(`note_${target.category}`), `Catatan ${target.label}`, 800, "sales-marketing"),
  }));
  const score = calculateDailyMarketingScore(details);
  const uploadedByCategory = new Map<SalesMarketingManagerKpiCategory, Awaited<ReturnType<typeof uploadSalesMarketingManagerFile>>[]>();

  for (const target of MANAGER_KPI_TARGETS) {
    const files = readManagerEvidenceFiles(formData, target.category);
    const uploadedFiles = [];

    for (const [index, file] of files.entries()) {
      try {
        uploadedFiles.push(await uploadSalesMarketingManagerFile({
          brand: assignment.brand,
          categoryFolder: categoryDriveFolder(target.category),
          date: reportDate,
          file,
          managerName: assignment.displayName || assignment.user.name,
          sequence: index + 1,
        }));
      } catch (error) {
        const message = error instanceof Error ? error.message : "Upload bukti KPI Manager gagal.";
        redirectWithFeedback("error", message, "sales-marketing");
      }
    }

    uploadedByCategory.set(target.category, uploadedFiles.filter(Boolean));
  }

  const hasAnyEvidenceByCategory = (category: SalesMarketingManagerKpiCategory) =>
    (uploadedByCategory.get(category)?.length ?? 0) > 0;
  const allFilledCategoriesHaveEvidence = details.every((detail) => detail.actualCount <= 0 || hasAnyEvidenceByCategory(detail.category));
  const reportStatus = formData.get("saveMode") === "draft" || !allFilledCategoriesHaveEvidence
    ? SalesMarketingManagerReportStatus.DRAFT
    : SalesMarketingManagerReportStatus.COMPLETE;

  const report = await prisma.$transaction(async (tx) => {
    const existing = await tx.salesMarketingManagerDailyReport.findUnique({
      where: {
        assignmentId_reportDate: {
          assignmentId: assignment.id,
          reportDate,
        },
      },
      select: { id: true },
    });
    const savedReport = await tx.salesMarketingManagerDailyReport.upsert({
      where: {
        assignmentId_reportDate: {
          assignmentId: assignment.id,
          reportDate,
        },
      },
      update: {
        achievedCount: score.achievedCount,
        assessedCategoryCount: score.categoryCount,
        note,
        scorePercent: score.scorePercent,
        status: reportStatus,
        submittedAt: reportStatus === SalesMarketingManagerReportStatus.COMPLETE ? new Date() : null,
      },
      create: {
        achievedCount: score.achievedCount,
        assessedCategoryCount: score.categoryCount,
        assignmentId: assignment.id,
        brand: assignment.brand,
        createdByUserId: user.id,
        note,
        reportDate,
        scorePercent: score.scorePercent,
        status: reportStatus,
        submittedAt: reportStatus === SalesMarketingManagerReportStatus.COMPLETE ? new Date() : null,
        userId: assignment.userId,
      },
    });

    for (const detail of details) {
      const savedDetail = await tx.salesMarketingManagerDailyDetail.upsert({
        where: {
          reportId_category: {
            category: detail.category,
            reportId: savedReport.id,
          },
        },
        update: {
          actualCount: detail.actualCount,
          note: detail.note,
          targetCount: detail.targetCount,
        },
        create: {
          actualCount: detail.actualCount,
          category: detail.category,
          note: detail.note,
          reportId: savedReport.id,
          targetCount: detail.targetCount,
        },
      });

      const uploadedFiles = uploadedByCategory.get(detail.category) ?? [];
      for (const uploaded of uploadedFiles) {
        if (!uploaded) continue;
        await tx.salesMarketingManagerAttachment.create({
          data: {
            activityDate: reportDate,
            brand: assignment.brand,
            category: detail.category,
            detailId: savedDetail.id,
            driveFileId: uploaded.fileId,
            driveUrl: uploaded.url,
            fileName: uploaded.fileName,
            fileSize: uploaded.fileSize,
            kind: SalesMarketingManagerAttachmentKind.KPI_EVIDENCE,
            managerUserId: assignment.userId,
            mimeType: uploaded.mimeType,
            originalFileName: uploaded.fileName,
            reportId: savedReport.id,
            status: SalesMarketingManagerAttachmentStatus.UPLOADED,
            uploaderUserId: user.id,
          },
        });
      }
    }

    await tx.salesMarketingAuditLog.create({
      data: {
        action: existing ? "UPDATE_MANAGER_KPI_REPORT" : "CREATE_MANAGER_KPI_REPORT",
        actorUserId: user.id,
        metadata: {
          achievedCount: score.achievedCount,
          reportStatus,
          scorePercent: score.scorePercent,
        },
        targetId: savedReport.id,
        targetType: "SalesMarketingManagerDailyReport",
      },
    });

    return savedReport;
  });

  refreshDashboard();
  redirectWithDashboardContext(
    "success",
    report.status === SalesMarketingManagerReportStatus.COMPLETE
      ? "KPI Marketing harian berhasil disimpan lengkap."
      : "KPI Marketing harian tersimpan sebagai draft. Lengkapi bukti untuk membuatnya lengkap.",
    getManagerActionContext(user),
  );
}

export async function saveSalesMarketingManagerDealAction(formData: FormData) {
  await rejectFrozenSalesMarketingAction();
  const user = await ensureSalesMarketingActor("sales-marketing", parseEmployeeDashboardTabValue(formData.get("employeeTab")));
  const assignmentId = parseRequiredString(formData.get("assignmentId"), "Assignment manager");
  const dealDate = parseDateInput(formData.get("dealDate"));

  if (!dealDate) {
    redirectWithFeedback("error", "Tanggal dealing belum valid.", "sales-marketing");
  }

  const assignment = await ensureSalesMarketingManagerAssignment({ actor: user, assignmentId });
  const contractValue = parseNonNegativeInteger(formData.get("contractValue"), "Nilai kontrak", "sales-marketing");
  const amountReceived = parseNonNegativeInteger(formData.get("amountReceived"), "Uang diterima", "sales-marketing");
  const paymentStatus = parseEnumValue(
    formData.get("paymentStatus"),
    Object.values(SalesMarketingManagerPaymentStatus),
    "Status pembayaran",
    "sales-marketing",
  );
  const paymentError = validateSalesDealPayment({ amountReceived, contractValue, paymentStatus });

  if (paymentError) {
    redirectWithFeedback("error", paymentError, "sales-marketing");
  }

  const contractFiles = formData
    .getAll("contractFile")
    .filter((file): file is File => file instanceof File && file.size > 0);

  if (contractFiles.length === 0) {
    redirectWithFeedback("error", "File kontrak wajib diunggah sebelum data dealing disimpan.", "sales-marketing");
  }

  const uploadedContracts: Array<DriveEvidenceUpload | null> = [];

  for (const [index, file] of contractFiles.entries()) {
    try {
      uploadedContracts.push(await uploadSalesMarketingManagerFile({
        brand: assignment.brand,
        categoryFolder: "Kontrak Sales",
        date: dealDate,
        file,
        managerName: assignment.displayName || assignment.user.name,
        sequence: index + 1,
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload kontrak sales gagal.";
      redirectWithFeedback("error", message, "sales-marketing");
    }
  }

  if (uploadedContracts.filter(Boolean).length === 0) {
    redirectWithFeedback("error", "Upload kontrak belum berhasil. Data dealing belum disimpan.", "sales-marketing");
  }

  const clientName = parseBoundedRequiredString(formData.get("clientName"), "Nama klien/vendor/perusahaan", 180);
  const jobType = parseBoundedRequiredString(formData.get("jobType"), "Jenis pekerjaan", 180);
  const deal = await prisma.$transaction(async (tx) => {
    const savedDeal = await tx.salesMarketingSalesDeal.create({
      data: {
        amountReceived,
        assignmentId: assignment.id,
        brand: assignment.brand,
        clientName,
        companyName: parseBoundedOptionalString(formData.get("companyName"), "Nama perusahaan", 180, "sales-marketing"),
        contractNumber: parseBoundedOptionalString(formData.get("contractNumber"), "Nomor/nama kontrak", 180, "sales-marketing"),
        contractValue,
        createdByUserId: user.id,
        dealDate,
        firstApproachBy: parseBoundedOptionalString(formData.get("firstApproachBy"), "Pihak approaching pertama", 180, "sales-marketing"),
        firstApproachDate: parseDateInput(formData.get("firstApproachDate")),
        isComplete: uploadedContracts.filter(Boolean).length > 0,
        jobType,
        note: parseBoundedOptionalString(formData.get("note"), "Catatan sales", 1200, "sales-marketing"),
        paymentStatus,
        prospectSource: parseBoundedOptionalString(formData.get("prospectSource"), "Sumber prospek", 180, "sales-marketing"),
        userId: assignment.userId,
      },
    });

    for (const uploaded of uploadedContracts) {
      if (!uploaded) continue;
      await tx.salesMarketingManagerAttachment.create({
        data: {
          activityDate: dealDate,
          brand: assignment.brand,
          driveFileId: uploaded.fileId,
          driveUrl: uploaded.url,
          fileName: uploaded.fileName,
          fileSize: uploaded.fileSize,
          kind: SalesMarketingManagerAttachmentKind.SALES_CONTRACT,
          managerUserId: assignment.userId,
          mimeType: uploaded.mimeType,
          originalFileName: uploaded.fileName,
          salesDealId: savedDeal.id,
          status: SalesMarketingManagerAttachmentStatus.UPLOADED,
          uploaderUserId: user.id,
        },
      });
    }

    await tx.salesMarketingAuditLog.create({
      data: {
        action: "CREATE_MANAGER_SALES_DEAL",
        actorUserId: user.id,
        metadata: {
          amountReceived,
          contractValue,
          paymentStatus,
          uploadedContracts: uploadedContracts.filter(Boolean).length,
        },
        targetId: savedDeal.id,
        targetType: "SalesMarketingSalesDeal",
      },
    });

    return savedDeal;
  });

  refreshDashboard();
  redirectWithDashboardContext(
    "success",
    deal.isComplete
      ? "Deal sales dan kontrak berhasil disimpan."
      : "Deal sales tersimpan sebagai draft. Upload kontrak agar data dinyatakan lengkap.",
    getManagerActionContext(user),
  );
}

export async function updateSalesMarketingPermissionAction(formData: FormData) {
  await rejectFrozenSalesMarketingAction();
  const user = await requireAuthenticatedUser();

  if (user.role !== UserRole.OWNER) {
    redirectWithFeedback("error", "Hanya Owner yang bisa mengatur akses Sales & Marketing.", "sales-marketing");
  }

  const targetUserId = parseRequiredString(formData.get("userId"), "Karyawan");
  const enabled = formData.get("enabled") === "on";
  const targetUser = await ensureAssignableUser(targetUserId);

  if (enabled) {
    await prisma.salesMarketingPermission.upsert({
      where: { userId: targetUser.id },
      update: {
        revokedAt: null,
        grantedByUserId: user.id,
      },
      create: {
        userId: targetUser.id,
        grantedByUserId: user.id,
      },
    });
  } else {
    await prisma.salesMarketingPermission.updateMany({
      where: { userId: targetUser.id },
      data: { revokedAt: new Date() },
    });
  }

  await writeSalesMarketingAudit(user.id, "SalesMarketingPermission", targetUser.id, enabled ? "GRANT" : "REVOKE");
  refreshDashboard();
  redirectWithFeedback(
    "success",
    enabled ? `Akses Sales & Marketing ${targetUser.name} aktif.` : `Akses Sales & Marketing ${targetUser.name} dinonaktifkan.`,
    "sales-marketing",
  );
}

export async function saveSalesMarketingProspectAction(formData: FormData) {
  await rejectFrozenSalesMarketingAction();
  const employeeTab = parseEmployeeDashboardTabValue(formData.get("employeeTab"));
  const user = await ensureSalesMarketingActor("sales-marketing", employeeTab);
  const ownerUserId = user.role === UserRole.OWNER
    ? parseRequiredString(formData.get("ownerUserId"), "Owner prospek")
    : user.id;
  const clientName = parseBoundedRequiredString(formData.get("clientName"), "Nama client", 160);
  const companyName = parseBoundedOptionalString(formData.get("companyName"), "Nama perusahaan", 160, "sales-marketing");
  const category = parseEnumValue(formData.get("category"), Object.values(ProspectCategory), "Kategori prospek", "sales-marketing");
  const offeredBrandValue = String(formData.get("offeredBrand") ?? "").trim();
  const contactChannel = parseEnumValue(formData.get("contactChannel"), Object.values(CommunicationChannel), "Channel komunikasi", "sales-marketing");
  const contactPerson = parseBoundedOptionalString(formData.get("contactPerson"), "Kontak PIC", 160, "sales-marketing");
  const contactValue = parseBoundedOptionalString(formData.get("contactValue"), "Detail kontak", 240, "sales-marketing");
  const firstContactedAt = parseDateInput(formData.get("firstContactedAt"));
  const nextFollowUpAt = parseDateInput(formData.get("nextFollowUpAt"));
  const status = parseEnumValue(formData.get("status"), Object.values(ProspectStatus), "Status prospek", "sales-marketing");
  const estimatedProjectValue = parseNonNegativeInteger(formData.get("estimatedProjectValue"), "Estimasi nilai project", "sales-marketing");
  const notes = parseBoundedOptionalString(formData.get("notes"), "Catatan prospek", 1200, "sales-marketing");
  const evidenceUrl = parseOptionalDriveUrl(formData.get("evidenceUrl"), "Link evidence", "sales-marketing");
  const offeredBrand = Object.values(BillingBrand).includes(offeredBrandValue as BillingBrand) ? offeredBrandValue as BillingBrand : null;

  if (user.role === UserRole.OWNER) {
    await ensureAssignableUser(ownerUserId);
  }

  const evidenceUpload = await uploadOptionalSalesMarketingEvidence({
    brand: offeredBrand,
    date: firstContactedAt ?? new Date(),
    employeeName: user.name,
    file: readOptionalEvidenceFile(formData),
    tab: "sales-marketing",
    title: clientName,
  });

  const prospect = await prisma.salesMarketingProspect.create({
    data: {
      ownerUserId,
      createdByUserId: user.id,
      clientName,
      companyName,
      category,
      offeredBrand,
      contactPerson,
      contactChannel,
      contactValue,
      firstContactedAt,
      nextFollowUpAt,
      status,
      estimatedProjectValue,
      notes,
      evidenceUrl: evidenceUpload?.url ?? evidenceUrl,
      evidenceDriveFileId: evidenceUpload?.fileId,
      evidenceDriveUrl: evidenceUpload?.url,
      evidenceFileName: evidenceUpload?.fileName,
      evidenceMimeType: evidenceUpload?.mimeType,
      evidenceFileSize: evidenceUpload?.fileSize,
      evidenceUploadedAt: evidenceUpload?.uploadedAt,
    },
  });

  await writeSalesMarketingAudit(user.id, "SalesMarketingProspect", prospect.id, "CREATE");
  refreshDashboard();
  redirectWithDashboardContext("success", "Prospek Sales & Marketing berhasil disimpan.", {
    tab: user.role === UserRole.OWNER ? "sales-marketing" : null,
    employeeTab: user.role === UserRole.KARYAWAN ? "sales-marketing" : null,
  });
}

export async function saveMarketingActivityAction(formData: FormData) {
  await rejectFrozenSalesMarketingAction();
  const employeeTab = parseEmployeeDashboardTabValue(formData.get("employeeTab"));
  const user = await ensureSalesMarketingActor("sales-marketing", employeeTab);
  const activityDate = parseDateInput(formData.get("activityDate"));

  if (!activityDate) {
    redirectWithFeedback("error", "Tanggal aktivitas marketing belum valid.", "sales-marketing");
  }

  const activityType = parseEnumValue(formData.get("activityType"), Object.values(MarketingActivityType), "Aktivitas marketing", "sales-marketing");
  const brand = parseEnumValue(formData.get("brand"), Object.values(BillingBrand), "Brand", "sales-marketing");
  const result = parseEnumValue(formData.get("result"), Object.values(MarketingActivityResult), "Hasil aktivitas", "sales-marketing");
  const reportStatus = SalesMarketingReportStatus.REVIEWED;
  const evidenceUrl = parseOptionalDriveUrl(formData.get("evidenceUrl"), "Link evidence", "sales-marketing");
  const activityTime = parseOptionalTime24(formData.get("activityTime"), "Jam aktivitas", "sales-marketing");

  if (!activityTime) {
    redirectWithFeedback("error", "Jam aktivitas wajib dipilih.", "sales-marketing");
  }

  const evidenceUpload = await uploadOptionalSalesMarketingEvidence({
    brand,
    date: activityDate,
    employeeName: user.name,
    file: readOptionalEvidenceFile(formData),
    tab: "sales-marketing",
    title: parseBoundedRequiredString(formData.get("description"), "Deskripsi aktivitas", 1200),
  });

  const activity = await prisma.salesMarketingActivity.create({
    data: {
      userId: user.id,
      createdByUserId: user.id,
      activityDate,
      activityTime,
      brand,
      activityType,
      activityCount: parsePositiveInteger(formData.get("activityCount"), "Jumlah aktivitas", "sales-marketing"),
      responseCount: parseNonNegativeInteger(formData.get("responseCount"), "Jumlah respon", "sales-marketing"),
      prospectCount: parseNonNegativeInteger(formData.get("prospectCount"), "Jumlah prospek", "sales-marketing"),
      result,
      description: parseBoundedRequiredString(formData.get("description"), "Deskripsi aktivitas", 1200),
      evidenceUrl: evidenceUpload?.url ?? evidenceUrl,
      evidenceDriveFileId: evidenceUpload?.fileId,
      evidenceDriveUrl: evidenceUpload?.url,
      evidenceFileName: evidenceUpload?.fileName,
      evidenceMimeType: evidenceUpload?.mimeType,
      evidenceFileSize: evidenceUpload?.fileSize,
      evidenceUploadedAt: evidenceUpload?.uploadedAt,
      reportStatus,
    },
  });

  await writeSalesMarketingAudit(user.id, "SalesMarketingActivity", activity.id, "CREATE", { reportStatus });
  refreshDashboard();
  redirectWithDashboardContext("success", "Laporan marketing berhasil disimpan.", {
    employeeTab: "sales-marketing",
  });
}

export async function saveSalesTransactionAction(formData: FormData) {
  await rejectFrozenSalesMarketingAction();
  const employeeTab = parseEmployeeDashboardTabValue(formData.get("employeeTab"));
  const user = await ensureSalesMarketingActor("sales-marketing", employeeTab);
  const transactionDate = parseDateInput(formData.get("transactionDate"));

  if (!transactionDate) {
    redirectWithFeedback("error", "Tanggal sales belum valid.", "sales-marketing");
  }

  const activityType = parseEnumValue(formData.get("activityType"), Object.values(SalesActivityType), "Aktivitas sales", "sales-marketing");
  const brand = parseEnumValue(formData.get("brand"), Object.values(BillingBrand), "Brand", "sales-marketing");
  const status = parseEnumValue(formData.get("status"), Object.values(SalesTransactionStatus), "Status transaksi", "sales-marketing");
  const reportStatus = SalesMarketingReportStatus.REVIEWED;
  const evidenceUrl = parseOptionalDriveUrl(formData.get("evidenceUrl"), "Link evidence", "sales-marketing");
  const projectName = parseBoundedRequiredString(formData.get("projectName"), "Nama project", 200);
  const evidenceUpload = await uploadOptionalSalesMarketingEvidence({
    brand,
    date: transactionDate,
    employeeName: user.name,
    file: readOptionalEvidenceFile(formData),
    tab: "sales-marketing",
    title: projectName,
  });

  const transaction = await prisma.salesMarketingTransaction.create({
    data: {
      userId: user.id,
      createdByUserId: user.id,
      transactionDate,
      clientName: parseBoundedRequiredString(formData.get("clientName"), "Nama client", 160),
      companyName: parseBoundedOptionalString(formData.get("companyName"), "Nama perusahaan", 160, "sales-marketing"),
      projectName,
      brand,
      activityType,
      documentNumber: parseBoundedOptionalString(formData.get("documentNumber"), "Nomor dokumen", 120, "sales-marketing"),
      totalProjectValue: parseNonNegativeInteger(formData.get("totalProjectValue"), "Total nilai project", "sales-marketing"),
      amount: parseNonNegativeInteger(formData.get("amount"), "Nominal transaksi", "sales-marketing"),
      paymentMethod: parseBoundedOptionalString(formData.get("paymentMethod"), "Metode pembayaran", 120, "sales-marketing"),
      status,
      note: parseBoundedOptionalString(formData.get("note"), "Catatan sales", 1200, "sales-marketing"),
      evidenceUrl: evidenceUpload?.url ?? evidenceUrl,
      evidenceDriveFileId: evidenceUpload?.fileId,
      evidenceDriveUrl: evidenceUpload?.url,
      evidenceFileName: evidenceUpload?.fileName,
      evidenceMimeType: evidenceUpload?.mimeType,
      evidenceFileSize: evidenceUpload?.fileSize,
      evidenceUploadedAt: evidenceUpload?.uploadedAt,
      reportStatus,
    },
  });

  await writeSalesMarketingAudit(user.id, "SalesMarketingTransaction", transaction.id, "CREATE", { reportStatus });
  refreshDashboard();
  redirectWithDashboardContext("success", "Laporan sales berhasil disimpan.", {
    employeeTab: "sales-marketing",
  });
}

export async function reviewSalesMarketingReportAction(formData: FormData) {
  await rejectFrozenSalesMarketingAction();
  const user = await requireAuthenticatedUser();

  if (user.role !== UserRole.OWNER) {
    redirectWithFeedback("error", "Hanya Owner yang bisa mereview laporan Sales & Marketing.", "sales-marketing");
  }

  const targetType = String(formData.get("targetType") ?? "").trim();
  const targetId = parseRequiredString(formData.get("targetId"), "Laporan");
  const action = String(formData.get("reviewAction") ?? "").trim();
  const ownerNote = parseBoundedOptionalString(formData.get("ownerNote"), "Catatan owner", 1000, "sales-marketing");
  const reportStatus =
    action === "revision" ? SalesMarketingReportStatus.REVISION_REQUESTED : SalesMarketingReportStatus.REVIEWED;

  if (targetType === "activity") {
    await prisma.salesMarketingActivity.update({
      where: { id: targetId },
      data: {
        reportStatus,
        reviewedByUserId: user.id,
        reviewedAt: new Date(),
        ownerNote,
      },
    });
  } else if (targetType === "transaction") {
    await prisma.salesMarketingTransaction.update({
      where: { id: targetId },
      data: {
        reportStatus,
        reviewedByUserId: user.id,
        reviewedAt: new Date(),
        ownerNote,
      },
    });
  } else {
    redirectWithFeedback("error", "Jenis laporan belum valid.", "sales-marketing");
  }

  await writeSalesMarketingAudit(user.id, targetType, targetId, action === "revision" ? "REVISION_REQUESTED" : "REVIEWED");
  refreshDashboard();
  redirectWithFeedback("success", "Review laporan Sales & Marketing berhasil disimpan.", "sales-marketing");
}

export async function createPaymentReceiptAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (user.role !== UserRole.OWNER) {
    redirectWithFeedback("error", "Hanya Owner yang bisa mengonfirmasi pembayaran.", dashboardTab);
  }

  const employeeId = parseRequiredString(formData.get("employeeId"), "Karyawan");
  const periodStart = parseDateInput(formData.get("periodStart"));
  const periodEnd = parseDateInput(formData.get("periodEnd"));
  const transferDate = parseDateInput(formData.get("transferDate"));
  const paymentMethod = parseRequiredString(formData.get("paymentMethod"), "Metode pembayaran");
  const referenceNumber = parseBoundedOptionalString(
    formData.get("referenceNumber"),
    "Nomor referensi transfer",
    120,
    dashboardTab,
  );
  const note = parseBoundedOptionalString(
    formData.get("paymentNote"),
    "Catatan pembayaran",
    1000,
    dashboardTab,
  );

  if (!periodStart || !periodEnd || periodEnd.getTime() < periodStart.getTime()) {
    redirectWithFeedback("error", "Periode pembayaran belum valid.", dashboardTab);
  }

  if (!transferDate) {
    redirectWithFeedback("error", "Tanggal transfer belum valid.", dashboardTab);
  }

  let receiptId: string;

  try {
    const receipt = await createPaymentReceipt({
      ownerId: user.id,
      ownerRole: user.role,
      employeeId,
      startDate: periodStart,
      endDate: periodEnd,
      transferDate,
      paymentMethod,
      referenceNumber,
      note,
    });

    receiptId = receipt.id;
    refreshDashboard();
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "EMPLOYEE_NOT_FOUND") {
        redirectWithFeedback("error", "Karyawan tidak ditemukan atau sudah tidak aktif.", dashboardTab);
      }

      if (error.message === "NO_ELIGIBLE_ITEMS") {
        redirectWithFeedback("error", "Tidak ada transaksi yang memenuhi syarat untuk tanda terima.", dashboardTab);
      }

      if (error.message === "ONLY_OWNER") {
        redirectWithFeedback("error", "Hanya Owner yang bisa mengonfirmasi pembayaran.", dashboardTab);
      }
    }

    console.error("[payment-receipt] create failed", error);
    redirectWithFeedback(
      "error",
      "Tanda terima belum berhasil dibuat. Pastikan item belum pernah dibayar lalu coba lagi.",
      dashboardTab,
    );
  }

  redirect(`/api/payment-receipts/${receiptId}/pdf`);
}

export async function checkInAction() {
  const user = await requireAuthenticatedUser();
  const now = new Date();
  const today = startOfDay(now);
  const schedule = resolveWorkdaySchedule(now, await getWorkdayOverrideForDate(now));

  if (schedule.isOff) {
    redirectWithFeedback(
      "error",
      `Hari ini terdeteksi sebagai hari libur atau non-kerja (${schedule.label}). Gunakan tombol OFF bila perlu mencatat status.`,
    );
  }

  const existing = await prisma.attendance.findUnique({
    where: {
      userId_date: {
        userId: user.id,
        date: today,
      },
    },
  });

  if (existing?.checkIn) {
    redirectWithFeedback("error", "Check-in hari ini sudah tercatat.");
  }

  await prisma.attendance.upsert({
    where: {
      userId_date: {
        userId: user.id,
        date: today,
      },
    },
    update: {
      checkIn: now,
      checkOut: null,
      status: resolveAttendanceStatus(now, now, schedule),
      ...(isAttendanceRuleV2ActiveForDate(today)
        ? buildAttendanceV2CheckInData({
            date: today,
            checkIn: now,
          })
        : {}),
    },
    create: {
      userId: user.id,
      date: today,
      checkIn: now,
      checkOut: null,
      status: resolveAttendanceStatus(now, now, schedule),
      ...(isAttendanceRuleV2ActiveForDate(today)
        ? buildAttendanceV2CheckInData({
            date: today,
            checkIn: now,
          })
        : {}),
    },
  });

  await syncUserKpisForDates(user.id, [now]);
  refreshDashboard();
  redirectWithFeedback("success", "Check-in berhasil dicatat.");
}

function sanitizeWorkDescription(value: FormDataEntryValue | null) {
  const normalized = String(value ?? "").trim();
  return normalized.length > 0 && normalized.length <= 1000 ? normalized : null;
}

function isCancellationReasonValue(value: string): value is CancellationReason {
  return Object.values(CancellationReason).includes(value as CancellationReason);
}

export async function checkOutAction(formData?: FormData) {
  const user = await requireAuthenticatedUser();
  const now = new Date();
  const today = startOfDay(now);

  const existing = await prisma.attendance.findUnique({
    where: {
      userId_date: {
        userId: user.id,
        date: today,
      },
    },
  });

  if (!existing?.checkIn) {
    redirectWithFeedback("error", "Anda belum check-in hari ini.");
  }

  if (existing.checkOut) {
    redirectWithFeedback("error", "Check-out hari ini sudah tercatat.");
  }

  const v2CheckoutData = isAttendanceRuleV2ActiveForDate(today)
    ? buildAttendanceV2CheckOutData({
        date: today,
        checkIn: existing.checkIn,
        checkOut: now,
      })
    : null;
  const isOvertimeCheckout = (v2CheckoutData?.overtimeCalculatedMinutes ?? 0) > 0;
  const overtimeBrandValue = String(formData?.get("overtimeWorkBrand") ?? "").trim();
  const overtimeWorkDescription = sanitizeWorkDescription(
    formData?.get("overtimeWorkDescription") ?? null,
  );

  if (isOvertimeCheckout && (!isBillingBrand(overtimeBrandValue) || !overtimeWorkDescription)) {
    redirectWithFeedback(
      "error",
      "Check-out lembur wajib memilih brand penanggung dan mengisi keterangan pekerjaan lembur.",
    );
  }

  await prisma.attendance.update({
    where: {
      id: existing.id,
    },
    data: {
      checkOut: now,
      ...(v2CheckoutData ?? {}),
      ...(isOvertimeCheckout
        ? {
            overtimeWorkBrand: overtimeBrandValue as BillingBrand,
            overtimeWorkDescription,
            overtimeBrandAllocations: {
              create: {
                brand: overtimeBrandValue as BillingBrand,
                minutes: v2CheckoutData?.overtimeCalculatedMinutes ?? 0,
                amount: Math.round(((v2CheckoutData?.overtimeCalculatedMinutes ?? 0) * OVERTIME_RATE_PER_HOUR) / 60),
                note: overtimeWorkDescription,
              },
            },
          }
        : {}),
    },
  });

  await syncUserKpisForDates(user.id, [now]);
  refreshDashboard();
  redirectWithFeedback("success", "Check-out berhasil dicatat.");
}

export async function markOffAction() {
  const user = await requireAuthenticatedUser();
  const now = new Date();
  const today = startOfDay(now);

  const existing = await prisma.attendance.findUnique({
    where: {
      userId_date: {
        userId: user.id,
        date: today,
      },
    },
  });

  if (existing?.checkIn) {
    redirectWithFeedback(
      "error",
      "Status OFF tidak bisa dipakai karena absensi hari ini sudah dimulai.",
    );
  }

  await prisma.attendance.upsert({
    where: {
      userId_date: {
        userId: user.id,
        date: today,
      },
    },
    update: {
      status: AttendanceStatus.OFF,
      checkIn: null,
      checkOut: null,
      ...(isAttendanceRuleV2ActiveForDate(today)
        ? {
            arrivalStatus: null,
            departureStatus: null,
            overtimeStatus: AttendanceOvertimeStatus.NONE,
            overtimeRuleVersion: null,
            overtimeMorningCalculatedMinutes: null,
            overtimeEveningCalculatedMinutes: null,
            overtimeCalculatedMinutes: null,
            overtimeApprovedMinutes: null,
            systemClosedAt: null,
            administrativeCheckOutAt: null,
            overtimeReviewedAt: null,
            overtimeReviewedByUserId: null,
            overtimeReviewerNote: null,
          }
        : {}),
    },
    create: {
      userId: user.id,
      date: today,
      status: AttendanceStatus.OFF,
      checkIn: null,
      checkOut: null,
      ...(isAttendanceRuleV2ActiveForDate(today)
        ? {
            arrivalStatus: null,
            departureStatus: null,
            overtimeStatus: AttendanceOvertimeStatus.NONE,
            overtimeRuleVersion: null,
            overtimeMorningCalculatedMinutes: null,
            overtimeEveningCalculatedMinutes: null,
            overtimeCalculatedMinutes: null,
            overtimeApprovedMinutes: null,
            systemClosedAt: null,
            administrativeCheckOutAt: null,
            overtimeReviewedAt: null,
            overtimeReviewedByUserId: null,
            overtimeReviewerNote: null,
          }
        : {}),
    },
  });

  await syncUserKpisForDates(user.id, [now]);
  refreshDashboard();
  redirectWithFeedback("success", "Status OFF berhasil dicatat.");
}

export async function updateAttendancePayValueAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (!canManageProgress(user.role)) {
    redirectWithFeedback("error", "Anda tidak memiliki izin mengoreksi hari dibayar.", dashboardTab);
  }

  const attendanceId = parseRequiredString(formData.get("attendanceId"), "Absensi");
  const paidDayValue = Number(String(formData.get("attendancePayValue") ?? "").trim());

  if (!Number.isInteger(paidDayValue) || !isValidPaidDayUnits(paidDayValue)) {
    redirectWithFeedback("error", "Nilai hari dibayar belum valid.", dashboardTab);
  }

  try {
    await prisma.$transaction(async (tx) => {
      const attendance = await tx.attendance.findUnique({
        where: {
          id: attendanceId,
        },
        select: {
          id: true,
          userId: true,
          date: true,
          attendancePayValue: true,
        },
      });

      if (!attendance) {
        throw new Error("ATTENDANCE_NOT_FOUND");
      }

      const dailyCompensation = await tx.employeeCompensation.findFirst({
        where: {
          userId: attendance.userId,
          payScheme: PayScheme.DAILY,
          effectiveFrom: {
            lte: attendance.date,
          },
          OR: [
            {
              effectiveUntil: null,
            },
            {
              effectiveUntil: {
                gte: attendance.date,
              },
            },
          ],
        },
        select: {
          id: true,
        },
      });

      if (!dailyCompensation) {
        throw new Error("PAY_SCHEME_NOT_DAILY");
      }

      await tx.attendance.update({
        where: {
          id: attendance.id,
        },
        data: {
          attendancePayValue: paidDayValue,
          attendancePayValueUpdatedAt: new Date(),
          attendancePayValueUpdatedByUserId: user.id,
        },
      });

      await tx.attendanceAuditLog.create({
        data: {
          attendanceId: attendance.id,
          actorUserId: user.id,
          actorRole: user.role,
          source: user.role === UserRole.OWNER ? AttendanceAuditSource.OWNER : AttendanceAuditSource.ADMIN,
          action: "UPDATE_ATTENDANCE_PAY_VALUE",
          beforePayload: {
            attendancePayValue: attendance.attendancePayValue,
          },
          afterPayload: {
            attendancePayValue: paidDayValue,
          },
        },
      });
    });
  } catch (error) {
    console.error("updateAttendancePayValueAction", error);
    redirectWithFeedback("error", "Hari dibayar belum berhasil dikoreksi.", dashboardTab);
  }

  refreshDashboard();
  redirectWithFeedback("success", "Hari dibayar berhasil dikoreksi.", dashboardTab);
}

function parseTimeValue(
  value: FormDataEntryValue | null,
  fieldLabel: string,
  employeeTab?: EmployeeDashboardTab | null,
) {
  const normalized = String(value ?? "").trim();

  if (!normalized) {
    redirectWithDashboardContext("error", `${fieldLabel} wajib diisi.`, { employeeTab });
  }

  if (!/^\d{1,2}:\d{2}$/.test(normalized)) {
    redirectWithDashboardContext("error", `${fieldLabel} belum valid.`, { employeeTab });
  }

  return normalized;
}

export async function submitAttendanceCorrectionAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const employeeTab = parseEmployeeDashboardTabValue(formData.get("employeeTab"));
  const redirectEmployeeFeedback = (type: FeedbackType, message: string): never =>
    redirectWithDashboardContext(type, message, { employeeTab });

  if (user.role !== UserRole.KARYAWAN) {
    redirectEmployeeFeedback("error", "Koreksi check-out hanya tersedia untuk akun karyawan.");
  }

  const attendanceId = parseRequiredString(formData.get("attendanceId"), "Absensi");
  const requestedCheckoutTime = parseTimeValue(
    formData.get("requestedCheckoutTime"),
    "Jam check-out yang diajukan",
    employeeTab,
  );
  const reason = parseBoundedRequiredString(formData.get("reason"), "Alasan lupa check-out", 1000);
  const workDescription = parseOptionalText(formData.get("workDescription"), "Pekerjaan atau project");
  const additionalNote = parseOptionalText(formData.get("additionalNote"), "Keterangan tambahan");

  const attendance = await prisma.attendance.findUnique({
    where: {
      id: attendanceId,
    },
    select: {
      id: true,
      userId: true,
      date: true,
    },
  });

  if (!attendance) {
    return redirectEmployeeFeedback("error", "Absensi yang ingin dikoreksi tidak ditemukan.");
  }

  if (attendance.userId !== user.id) {
    return redirectEmployeeFeedback("error", "Absensi yang ingin dikoreksi tidak ditemukan.");
  }

  const requestedCheckoutAt = buildRequestedCheckoutAt(attendance.date, requestedCheckoutTime);

  if (!requestedCheckoutAt) {
    return redirectEmployeeFeedback("error", "Jam check-out yang diajukan belum valid.");
  }

  try {
    await submitAttendanceCorrectionRequest({
      attendanceId,
      employeeId: user.id,
      requestedCheckoutAt,
      reason,
      workDescription,
      additionalNote,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ABSENSI_TIDAK_DITEMUKAN") {
        redirectEmployeeFeedback("error", "Absensi yang ingin dikoreksi tidak ditemukan.");
      }

      if (error.message === "CHECKIN_BELUM_ADA") {
        redirectEmployeeFeedback("error", "Absensi ini belum memiliki data check-in.");
      }

      if (error.message === "CHECKOUT_SUDAH_ADA") {
        redirectEmployeeFeedback("error", "Absensi ini sudah memiliki check-out aktual.");
      }

      if (error.message === "RULE_V2_BELUM_AKTIF") {
        redirectEmployeeFeedback("error", "Koreksi check-out v2 belum aktif untuk tanggal absensi ini.");
      }

      if (error.message === "BATAS_KOREKSI_SUDAH_LEWAT") {
        const config = getAttendanceRuleConfig();
        redirectEmployeeFeedback(
          "error",
          `Batas pengajuan koreksi check-out sudah lewat. Default batas saat ini adalah ${config.correctionDeadlineLabel} WIB pada hari berikutnya.`,
        );
      }

      if (error.message === "JAM_CHECKOUT_TIDAK_MASUK_AKAL") {
        redirectEmployeeFeedback("error", "Jam check-out yang diajukan harus berada pada tanggal kerja yang sama.");
      }

      if (error.message === "JAM_CHECKOUT_HARUS_SETELAH_CHECKIN") {
        redirectEmployeeFeedback("error", "Jam check-out yang diajukan harus setelah check-in.");
      }

      if (error.message === "SUDAH_ADA_KOREKSI_AKTIF") {
        redirectEmployeeFeedback("error", "Masih ada pengajuan koreksi aktif untuk absensi ini.");
      }
    }

    console.error("[attendance-correction] submit failed", error);
    redirectEmployeeFeedback("error", "Pengajuan koreksi check-out belum berhasil disimpan.");
  }

  refreshDashboard();
  redirectEmployeeFeedback("success", "Pengajuan koreksi check-out berhasil dikirim untuk ditinjau Owner/PIC.");
}

export async function reviewAttendanceCorrectionAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (!canManageProgress(user.role)) {
    redirectWithFeedback("error", "Hanya Owner atau PIC yang bisa memverifikasi koreksi absensi.", dashboardTab);
  }

  const requestId = parseRequiredString(formData.get("requestId"), "Pengajuan koreksi");
  const decisionValue = parseRequiredString(formData.get("decision"), "Keputusan");
  const reviewerNote = parseOptionalText(formData.get("reviewerNote"), "Catatan keputusan");
  const approvedCheckoutTimeRaw = String(formData.get("approvedCheckoutTime") ?? "").trim();
  const approvedMinutesRaw = String(formData.get("approvedMinutes") ?? "").trim();

  const decision =
    decisionValue === "approve" || decisionValue === "partial" || decisionValue === "reject"
      ? decisionValue
      : null;

  if (!decision) {
    redirectWithFeedback("error", "Keputusan verifikasi belum valid.", dashboardTab);
  }

  const request = await prisma.attendanceCorrectionRequest.findUnique({
    where: {
      id: requestId,
    },
    select: {
      id: true,
      attendanceId: true,
      attendance: {
        select: {
          date: true,
        },
      },
    },
  });

  if (!request) {
    redirectWithFeedback("error", "Pengajuan koreksi tidak ditemukan.", dashboardTab);
  }

  const approvedCheckoutAt =
    approvedCheckoutTimeRaw.length > 0
      ? buildRequestedCheckoutAt(request.attendance.date, approvedCheckoutTimeRaw)
      : null;

  if (approvedCheckoutTimeRaw.length > 0 && !approvedCheckoutAt) {
    redirectWithFeedback("error", "Jam check-out persetujuan belum valid.", dashboardTab);
  }

  const approvedMinutesValue =
    approvedMinutesRaw.length > 0 ? Number(approvedMinutesRaw) : null;

  if (
    approvedMinutesRaw.length > 0 &&
    (
      approvedMinutesValue === null ||
      Number.isNaN(approvedMinutesValue) ||
      !Number.isFinite(approvedMinutesValue) ||
      approvedMinutesValue < 0
    )
  ) {
    redirectWithFeedback("error", "Menit lembur yang disetujui harus berupa angka valid.", dashboardTab);
  }

  try {
    await reviewAttendanceCorrectionRequest({
      requestId,
      reviewerUserId: user.id,
      reviewerRole: user.role === UserRole.OWNER ? UserRole.OWNER : UserRole.ADMIN,
      decision,
      approvedCheckoutAt,
      approvedMinutes: approvedMinutesValue,
      reviewerNote,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "KOREKSI_TIDAK_DITEMUKAN") {
        redirectWithFeedback("error", "Pengajuan koreksi tidak ditemukan.", dashboardTab);
      }

      if (error.message === "KOREKSI_SUDAH_DIPROSES") {
        redirectWithFeedback("error", "Pengajuan koreksi ini sudah diproses sebelumnya.", dashboardTab);
      }

      if (error.message === "TIDAK_BISA_MENYETUJUI_DIRI_SENDIRI") {
        redirectWithFeedback("error", "Karyawan tidak bisa menyetujui koreksi absensinya sendiri.", dashboardTab);
      }

      if (error.message === "JAM_CHECKOUT_PERSETUJUAN_TIDAK_VALID") {
        redirectWithFeedback("error", "Jam check-out persetujuan harus berada pada tanggal absensi yang sama dan setelah check-in.", dashboardTab);
      }
    }

    console.error("[attendance-correction] review failed", error);
    redirectWithFeedback("error", "Keputusan koreksi absensi belum berhasil disimpan.", dashboardTab);
  }

  refreshDashboard();
  redirectWithFeedback("success", "Keputusan verifikasi absensi berhasil disimpan.", dashboardTab);
}

export async function reviewAttendanceOvertimeAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));
  const reviewAnchor = "attendance-verification-queue";

  if (!canManageProgress(user.role)) {
    redirectWithFeedbackAtAnchor("error", "Hanya Owner atau PIC yang bisa memverifikasi lembur.", dashboardTab, reviewAnchor);
  }

  const attendanceId = parseRequiredString(formData.get("attendanceId"), "Absensi");
  const decisionValue = parseRequiredString(formData.get("decision"), "Keputusan");
  const reviewerNote = parseOptionalText(formData.get("reviewerNote"), "Catatan keputusan");
  const approvedCheckoutTimeRaw = String(formData.get("approvedCheckoutTime") ?? "").trim();
  const approvedMinutesRaw = String(formData.get("approvedMinutes") ?? "").trim();
  const overtimeWorkBrandRaw = String(formData.get("overtimeWorkBrand") ?? "").trim();
  const requestId = String(formData.get("requestId") ?? "").trim();

  const decision =
    decisionValue === "approve" || decisionValue === "partial" || decisionValue === "reject"
      ? decisionValue
      : null;

  if (!decision) {
    redirectWithFeedbackAtAnchor("error", "Keputusan verifikasi belum valid.", dashboardTab, reviewAnchor);
  }

  const overtimeWorkBrand =
    overtimeWorkBrandRaw.length > 0 && Object.values(BillingBrand).includes(overtimeWorkBrandRaw as BillingBrand)
      ? (overtimeWorkBrandRaw as BillingBrand)
      : null;

  if (overtimeWorkBrandRaw.length > 0 && !overtimeWorkBrand) {
    redirectWithFeedbackAtAnchor("error", "Brand penanggung lembur belum valid.", dashboardTab, reviewAnchor);
  }

  const attendance = await prisma.attendance.findUnique({
    where: {
      id: attendanceId,
    },
    select: {
      id: true,
      date: true,
    },
  });

  if (!attendance) {
    redirectWithFeedbackAtAnchor("error", "Absensi tidak ditemukan.", dashboardTab, reviewAnchor);
  }

  const approvedCheckoutAt =
    approvedCheckoutTimeRaw.length > 0
      ? buildRequestedCheckoutAt(attendance.date, approvedCheckoutTimeRaw)
      : null;

  if (approvedCheckoutTimeRaw.length > 0 && !approvedCheckoutAt) {
    redirectWithFeedbackAtAnchor("error", "Jam check-out persetujuan belum valid.", dashboardTab, reviewAnchor);
  }

  const approvedMinutesValue =
    approvedMinutesRaw.length > 0 ? Number(approvedMinutesRaw) : null;

  if (
    approvedMinutesRaw.length > 0 &&
    (
      approvedMinutesValue === null ||
      Number.isNaN(approvedMinutesValue) ||
      !Number.isFinite(approvedMinutesValue) ||
      approvedMinutesValue < 0
    )
  ) {
    redirectWithFeedbackAtAnchor("error", "Menit lembur yang disetujui harus berupa angka valid.", dashboardTab, reviewAnchor);
  }

  try {
    if (requestId) {
      await reviewAttendanceCorrectionRequest({
        requestId,
        reviewerUserId: user.id,
        reviewerRole: user.role === UserRole.OWNER ? UserRole.OWNER : UserRole.ADMIN,
        decision,
        approvedCheckoutAt,
        approvedMinutes: approvedMinutesValue,
        reviewerNote,
      });
    } else {
      await reviewAttendanceOvertimeDirect({
        attendanceId,
        reviewerUserId: user.id,
        reviewerRole: user.role === UserRole.OWNER ? UserRole.OWNER : UserRole.ADMIN,
        decision,
        approvedCheckoutAt,
        approvedMinutes: approvedMinutesValue,
        overtimeWorkBrand,
        reviewerNote,
      });
    }
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ABSENSI_TIDAK_DITEMUKAN") {
        redirectWithFeedbackAtAnchor("error", "Absensi tidak ditemukan.", dashboardTab, reviewAnchor);
      }

      if (error.message === "RULE_V2_BELUM_AKTIF") {
        redirectWithFeedbackAtAnchor("error", "Aturan absensi v2 belum aktif untuk absensi ini.", dashboardTab, reviewAnchor);
      }

      if (error.message === "KOREKSI_TIDAK_DITEMUKAN") {
        redirectWithFeedbackAtAnchor("error", "Pengajuan koreksi tidak ditemukan.", dashboardTab, reviewAnchor);
      }

      if (error.message === "KOREKSI_SUDAH_DIPROSES") {
        redirectWithFeedbackAtAnchor("error", "Pengajuan koreksi ini sudah diproses sebelumnya.", dashboardTab, reviewAnchor);
      }

      if (error.message === "TIDAK_BISA_MENYETUJUI_DIRI_SENDIRI") {
        redirectWithFeedbackAtAnchor("error", "Karyawan tidak bisa menyetujui lembur atau koreksi absensinya sendiri.", dashboardTab, reviewAnchor);
      }

      if (error.message === "JAM_CHECKOUT_PERSETUJUAN_TIDAK_VALID") {
        redirectWithFeedbackAtAnchor("error", "Jam check-out persetujuan harus berada pada tanggal absensi yang sama dan setelah check-in.", dashboardTab, reviewAnchor);
      }
    }

    console.error("[attendance-overtime] review failed", error);
    redirectWithFeedbackAtAnchor("error", "Keputusan verifikasi lembur belum berhasil disimpan.", dashboardTab, reviewAnchor);
  }

  refreshDashboard();
  redirectWithFeedbackAtAnchor("success", "Keputusan verifikasi lembur berhasil disimpan.", dashboardTab, reviewAnchor);
}

export async function cancelAttendanceOvertimeAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));
  const reviewAnchor = "attendance-verification-queue";

  if (!canManageProgress(user.role)) {
    redirectWithFeedbackAtAnchor("error", "Hanya Owner atau PIC yang bisa membatalkan lembur.", dashboardTab, reviewAnchor);
  }

  const attendanceId = parseRequiredString(formData.get("attendanceId"), "Absensi");
  const reasonValue = parseRequiredString(formData.get("cancellationReason"), "Alasan pembatalan");
  const cancellationNote = parseOptionalText(formData.get("cancellationNote"), "Keterangan pembatalan");
  const duplicateOfAttendanceId = String(formData.get("duplicateOfAttendanceId") ?? "").trim() || null;

  if (!isCancellationReasonValue(reasonValue)) {
    redirectWithFeedbackAtAnchor("error", "Alasan pembatalan belum valid.", dashboardTab, reviewAnchor);
  }

  if (!cancellationNote) {
    redirectWithFeedbackAtAnchor("error", "Keterangan pembatalan wajib diisi.", dashboardTab, reviewAnchor);
  }

  try {
    await prisma.$transaction(async (tx) => {
      const attendance = await tx.attendance.findUnique({
        where: {
          id: attendanceId,
        },
        select: {
          id: true,
          checkIn: true,
          checkOut: true,
          administrativeCheckOutAt: true,
          arrivalStatus: true,
          departureStatus: true,
          overtimeStatus: true,
          overtimeCalculatedMinutes: true,
          overtimeApprovedMinutes: true,
          systemClosedAt: true,
          paymentReceiptItem: {
            select: {
              id: true,
            },
          },
        },
      });

      if (!attendance) {
        throw new Error("ABSENSI_TIDAK_DITEMUKAN");
      }

      if (attendance.paymentReceiptItem || attendance.overtimeStatus === AttendanceOvertimeStatus.CANCELED) {
        throw new Error("LEMBUR_TIDAK_BISA_DIBATALKAN");
      }

      if (
        attendance.overtimeStatus === AttendanceOvertimeStatus.APPROVED ||
        attendance.overtimeStatus === AttendanceOvertimeStatus.PARTIALLY_APPROVED
      ) {
        throw new Error("LEMBUR_SUDAH_DISETUJUI");
      }

      const beforePayload = {
        attendanceId: attendance.id,
        checkIn: attendance.checkIn?.toISOString() ?? null,
        checkOut: attendance.checkOut?.toISOString() ?? null,
        administrativeCheckOutAt: attendance.administrativeCheckOutAt?.toISOString() ?? null,
        arrivalStatus: attendance.arrivalStatus,
        departureStatus: attendance.departureStatus,
        overtimeStatus: attendance.overtimeStatus,
        overtimeCalculatedMinutes: attendance.overtimeCalculatedMinutes,
        overtimeApprovedMinutes: attendance.overtimeApprovedMinutes,
        systemClosedAt: attendance.systemClosedAt?.toISOString() ?? null,
      };

      const updated = await tx.attendance.update({
        where: {
          id: attendance.id,
        },
        data: {
          overtimeStatus: AttendanceOvertimeStatus.CANCELED,
          overtimeApprovedMinutes: 0,
          overtimeCanceledAt: new Date(),
          overtimeCanceledByUserId: user.id,
          overtimeCancellationReason: reasonValue,
          overtimeCancellationNote: cancellationNote,
          duplicateOfAttendanceId:
            reasonValue === CancellationReason.DUPLICATE ? duplicateOfAttendanceId : null,
        },
      });

      await tx.attendanceAuditLog.create({
        data: {
          attendanceId: attendance.id,
          actorUserId: user.id,
          actorRole: user.role === UserRole.OWNER ? UserRole.OWNER : UserRole.ADMIN,
          source: user.role === UserRole.OWNER ? AttendanceAuditSource.OWNER : AttendanceAuditSource.ADMIN,
          action: "OVERTIME_CANCELED",
          reason: reasonValue,
          beforePayload,
          afterPayload: {
            overtimeStatus: updated.overtimeStatus,
            overtimeApprovedMinutes: updated.overtimeApprovedMinutes,
            overtimeCanceledAt: updated.overtimeCanceledAt?.toISOString() ?? null,
            overtimeCanceledByUserId: user.id,
            overtimeCancellationReason: updated.overtimeCancellationReason,
            overtimeCancellationNote: updated.overtimeCancellationNote,
            duplicateOfAttendanceId: updated.duplicateOfAttendanceId,
          },
        },
      });
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ABSENSI_TIDAK_DITEMUKAN") {
        redirectWithFeedbackAtAnchor("error", "Absensi tidak ditemukan.", dashboardTab, reviewAnchor);
      }

      if (error.message === "LEMBUR_TIDAK_BISA_DIBATALKAN" || error.message === "LEMBUR_SUDAH_DISETUJUI") {
        redirectWithFeedbackAtAnchor("error", "Lembur ini tidak bisa dibatalkan langsung karena sudah diproses atau dibayar.", dashboardTab, reviewAnchor);
      }
    }

    console.error("[attendance-overtime] cancel failed", error);
    redirectWithFeedbackAtAnchor("error", "Lembur belum berhasil dibatalkan.", dashboardTab, reviewAnchor);
  }

  refreshDashboard();
  redirectWithFeedbackAtAnchor("success", "Data lembur berhasil dibatalkan.", dashboardTab, reviewAnchor);
}

export async function submitStopCardAction(formData: FormData) {
  const user = await requireAuthenticatedUser();

  if (user.role !== UserRole.KARYAWAN) {
    redirectWithFeedback("error", "STOP CARD hanya tersedia untuk akun karyawan.");
  }

  const title = parseBoundedRequiredString(formData.get("title"), "Judul STOP CARD", 120);
  const content = parseBoundedRequiredString(formData.get("content"), "Isi STOP CARD", 3000);

  await prisma.stopCard.create({
    data: {
      userId: user.id,
      title,
      content,
      status: StopCardStatus.BARU,
    },
  });

  refreshDashboard();
  redirectWithFeedback(
    "success",
    "STOP CARD berhasil dikirim. Owner akan melihat isi laporan ini tanpa identitas pengirim.",
  );
}

export async function updateStopCardStatusAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (user.role !== UserRole.OWNER) {
    redirectWithFeedback("error", "Hanya Owner yang bisa memperbarui status STOP CARD.", dashboardTab);
  }

  const stopCardId = parseRequiredString(formData.get("stopCardId"), "ID STOP CARD");
  const status = parseStopCardStatus(formData.get("status"));

  const existing = await prisma.stopCard.findUnique({
    where: {
      id: stopCardId,
    },
    select: {
      id: true,
    },
  });

  if (!existing) {
    redirectWithFeedback("error", "STOP CARD tidak ditemukan.", dashboardTab);
  }

  await prisma.stopCard.update({
    where: {
      id: stopCardId,
    },
    data: {
      status,
    },
  });

  refreshDashboard();
  redirectWithFeedback("success", "Status STOP CARD berhasil diperbarui.", dashboardTab);
}

export async function hideStopCardFromDashboardAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (user.role !== UserRole.OWNER) {
    redirectWithFeedback(
      "error",
      "Hanya Owner yang bisa menyembunyikan STOP CARD dari dashboard.",
      dashboardTab,
    );
  }

  const stopCardId = parseRequiredString(formData.get("stopCardId"), "ID STOP CARD");
  const existing = await prisma.stopCard.findUnique({
    where: {
      id: stopCardId,
    },
    select: {
      id: true,
      status: true,
      hiddenFromOwnerDashboard: true,
    },
  });

  if (!existing) {
    redirectWithFeedback("error", "STOP CARD tidak ditemukan.", dashboardTab);
  }

  if (existing.hiddenFromOwnerDashboard) {
    redirectWithFeedback("success", "STOP CARD sudah disembunyikan dari dashboard.", dashboardTab);
  }

  if (existing.status !== StopCardStatus.SELESAI) {
    redirectWithFeedback(
      "error",
      "STOP CARD hanya bisa disembunyikan setelah status owner menjadi Selesai.",
      dashboardTab,
    );
  }

  await prisma.stopCard.update({
    where: {
      id: stopCardId,
    },
    data: {
      hiddenFromOwnerDashboard: true,
      hiddenFromOwnerDashboardAt: new Date(),
      hiddenFromOwnerDashboardByUserId: user.id,
    },
  });

  refreshDashboard();
  redirectWithFeedback("success", "STOP CARD berhasil disembunyikan dari dashboard.", dashboardTab);
}

export async function createProgressAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (!canManageWorklist(user.role)) {
    redirectWithFeedback("error", "Hanya Owner atau Admin yang bisa membuat progres baru.", dashboardTab);
  }

  const pekerjaan = parseJobName(formData.get("pekerjaan"));
  const detail = parseOptionalText(formData.get("detail"), "Detail pekerjaan");
  const userId = parseRequiredString(formData.get("userId"), "Nama karyawan");
  const targetSelesai = parseDateInput(formData.get("targetSelesai"));
  const tanggalMulai = parseDateInput(formData.get("tanggalMulai"));

  if (!targetSelesai || !tanggalMulai) {
    redirectWithFeedback("error", "Tanggal mulai dan target selesai wajib diisi.", dashboardTab);
  }

  await ensureAssignableUser(userId);

  const progress = await prisma.dailyProgress.create({
    data: {
      pekerjaan,
      detail,
      userId,
      targetSelesai,
      tanggalMulai,
      isDone: false,
      closing: false,
    },
  });

  await syncUserKpisForDates(userId, [
    progress.createdAt,
    progress.targetSelesai,
    progress.tanggalMulai,
  ]);
  refreshDashboard();
  redirectWithFeedback("success", "Progres baru berhasil ditambahkan.", dashboardTab);
}

export async function createProgressFromPlannerAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (!canManageWorklist(user.role)) {
    redirectWithFeedback("error", "Hanya Owner atau Admin yang bisa membuat progres dari Planner.", dashboardTab);
  }

  const plannerMirrorId = parseRequiredString(formData.get("plannerMirrorId"), "Agenda Planner");
  const pekerjaan = parseJobName(formData.get("pekerjaan"));
  const userId = parseRequiredString(formData.get("userId"), "Nama karyawan");
  const extraDetail = parseOptionalText(formData.get("detail"), "Detail pekerjaan");

  await ensureAssignableUser(userId);

  const plannerEvent = await prisma.plannerCalendarEventMirror.findFirst({
    where: {
      id: plannerMirrorId,
      isDeleted: false,
      status: {
        not: "arsip",
      },
    },
  });

  if (!plannerEvent) {
    redirectWithFeedback("error", "Agenda Planner tidak ditemukan atau sudah tidak aktif.", dashboardTab);
  }

  const existingLink = await prisma.dailyProgress.findFirst({
    where: {
      userId,
      plannerEventMirrorId: plannerEvent.id,
      canceledAt: null,
    },
    select: {
      id: true,
    },
  });

  if (existingLink) {
    redirectWithFeedback("error", "Agenda Planner ini sudah dibuat menjadi progress untuk karyawan tersebut.", dashboardTab);
  }

  const plannerDetail = [
    `Agenda Planner: ${plannerEvent.title}`,
    plannerEvent.brand ? `Brand: ${plannerEvent.brand}` : null,
    [plannerEvent.startTime, plannerEvent.endTime].filter(Boolean).length
      ? `Jam: ${[plannerEvent.startTime, plannerEvent.endTime].filter(Boolean).join(" - ")}`
      : null,
    plannerEvent.location ? `Lokasi: ${plannerEvent.location}` : null,
    extraDetail,
  ].filter(Boolean).join("\n");

  const progress = await prisma.dailyProgress.create({
    data: {
      pekerjaan,
      detail: plannerDetail,
      userId,
      targetSelesai: plannerEvent.eventDate,
      tanggalMulai: plannerEvent.eventDate,
      source: "planner",
      plannerEventId: plannerEvent.externalId,
      plannerEventMirrorId: plannerEvent.id,
      plannerEventSourceUpdatedAt: plannerEvent.sourceUpdatedAt,
      isDone: false,
      closing: false,
    },
  });

  await syncUserKpisForDates(userId, [
    progress.createdAt,
    progress.targetSelesai,
    progress.tanggalMulai,
  ]);
  refreshDashboard();
  redirectWithFeedback("success", "Agenda Planner berhasil dibuat menjadi progress OPS.", dashboardTab);
}

export async function updateManagerProgressAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (!canManageWorklist(user.role)) {
    redirectWithFeedback("error", "Anda tidak memiliki izin untuk mengubah progres ini.", dashboardTab);
  }

  const progressId = parseRequiredString(formData.get("progressId"), "ID progres");
  const pekerjaan = parseJobName(formData.get("pekerjaan"));
  const detail = parseOptionalText(formData.get("detail"), "Detail pekerjaan");
  const userId = parseRequiredString(formData.get("userId"), "Nama karyawan");

  const progress = await prisma.dailyProgress.findUnique({
    where: {
      id: progressId,
    },
  });

  if (!progress) {
    redirectWithFeedback("error", "Baris progres tidak ditemukan.", dashboardTab);
  }

  if (progress.canceledAt) {
    redirectWithFeedback("error", "Pekerjaan yang sudah dibatalkan tidak bisa diubah.", dashboardTab);
  }

  await ensureAssignableUser(userId);

  const submittedTargetSelesai = parseDateInput(formData.get("targetSelesai"));
  const targetSelesai = progress.targetSelesai ?? submittedTargetSelesai;
  const tanggalMulai = parseDateInput(formData.get("tanggalMulai"));
  const submittedTanggalSelesai = parseDateInput(formData.get("tanggalSelesai"));
  const tanggalRevisi = parseDateInput(formData.get("tanggalRevisi"));
  const revisiDone = parseDateInput(formData.get("revisiDone"));
  const isDone = formData.get("isDone") === "on";
  const closing = formData.get("closing") === "on";
  const tanggalSelesai = closing
    ? submittedTanggalSelesai ?? startOfDay(new Date())
    : submittedTanggalSelesai;

  const resolvedIsDone = closing || isDone || Boolean(tanggalSelesai || revisiDone);

  const updated = await prisma.dailyProgress.update({
    where: {
      id: progress.id,
    },
    data: {
      pekerjaan,
      detail,
      userId,
      targetSelesai,
      tanggalMulai,
      tanggalSelesai,
      tanggalRevisi,
      revisiDone,
      isDone: resolvedIsDone,
      closing,
    },
  });

  const affectedDates = [
    progress.createdAt,
    progress.targetSelesai,
    progress.tanggalMulai,
    progress.tanggalSelesai,
    progress.tanggalRevisi,
    progress.revisiDone,
    updated.createdAt,
    updated.targetSelesai,
    updated.tanggalMulai,
    updated.tanggalSelesai,
    updated.tanggalRevisi,
    updated.revisiDone,
  ];

  if (progress.userId !== updated.userId) {
    await syncUserKpisForDates(progress.userId, affectedDates);
  }

  await syncUserKpisForDates(updated.userId, affectedDates);
  refreshDashboard();
  redirectWithFeedback("success", "Progres berhasil diperbarui.", dashboardTab);
}

export async function updateManagerProgressInlineAction(
  formData: FormData,
): Promise<UpdateManagerProgressInlineResult> {
  const user = await requireAuthenticatedUser();

  if (!canManageWorklist(user.role)) {
    return {
      ok: false,
      message: "Anda tidak memiliki izin untuk mengubah progres ini.",
    };
  }

  const progressId = String(formData.get("progressId") ?? "").trim();
  const pekerjaan = String(formData.get("pekerjaan") ?? "").trim();
  const detailRaw = String(formData.get("detail") ?? "").trim();
  const userId = String(formData.get("userId") ?? "").trim();

  if (!progressId || !pekerjaan || !userId) {
    return {
      ok: false,
      message: "Data progres wajib diisi lengkap.",
    };
  }

  if (!isKnownJobName(pekerjaan)) {
    return {
      ok: false,
      message: "Pilih pekerjaan dari daftar yang tersedia.",
    };
  }

  if (detailRaw.length > 1000) {
    return {
      ok: false,
      message: "Detail pekerjaan maksimal 1000 karakter.",
    };
  }

  const progress = await prisma.dailyProgress.findUnique({
    where: {
      id: progressId,
    },
  });

  if (!progress) {
    return {
      ok: false,
      message: "Baris progres tidak ditemukan.",
    };
  }

  if (progress.canceledAt) {
    return {
      ok: false,
      message: "Pekerjaan yang sudah dibatalkan tidak bisa diubah.",
    };
  }

  const supportsUserArchiving = await hasUserArchivingColumns();
  const targetUser = supportsUserArchiving
    ? await prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          role: true,
          isActive: true,
        },
      })
    : await prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          role: true,
        },
      });

  if (
    !targetUser ||
    targetUser.role !== UserRole.KARYAWAN ||
    ("isActive" in targetUser && !targetUser.isActive)
  ) {
    return {
      ok: false,
      message: "Karyawan tujuan tidak ditemukan.",
    };
  }

  const submittedTargetSelesai = parseDateInput(formData.get("targetSelesai"));
  const targetSelesai = progress.targetSelesai ?? submittedTargetSelesai;
  const tanggalMulai = parseDateInput(formData.get("tanggalMulai"));
  const submittedTanggalSelesai = parseDateInput(formData.get("tanggalSelesai"));
  const tanggalRevisi = parseDateInput(formData.get("tanggalRevisi"));
  const revisiDone = parseDateInput(formData.get("revisiDone"));
  const isDone = formData.get("isDone") === "on";
  const closing = formData.get("closing") === "on";
  const tanggalSelesai = closing
    ? submittedTanggalSelesai ?? startOfDay(new Date())
    : submittedTanggalSelesai;
  const resolvedIsDone = closing || isDone || Boolean(tanggalSelesai || revisiDone);

  const updated = await prisma.dailyProgress.update({
    where: {
      id: progress.id,
    },
    data: {
      pekerjaan,
      detail: detailRaw || null,
      userId,
      targetSelesai,
      tanggalMulai,
      tanggalSelesai,
      tanggalRevisi,
      revisiDone,
      isDone: resolvedIsDone,
      closing,
    },
    include: {
      user: {
        select: {
          name: true,
        },
      },
    },
  });

  const affectedDates = [
    progress.createdAt,
    progress.targetSelesai,
    progress.tanggalMulai,
    progress.tanggalSelesai,
    progress.tanggalRevisi,
    progress.revisiDone,
    updated.createdAt,
    updated.targetSelesai,
    updated.tanggalMulai,
    updated.tanggalSelesai,
    updated.tanggalRevisi,
    updated.revisiDone,
  ];

  if (progress.userId !== updated.userId) {
    await syncUserKpisForDates(progress.userId, affectedDates);
  }

  await syncUserKpisForDates(updated.userId, affectedDates);
  refreshDashboard();

  return {
    ok: true,
    row: serializeManagerProgressRow(updated),
    movedToCompleted: updated.closing,
    message: updated.closing
      ? "Pekerjaan langsung dipindahkan ke completed recap."
      : "Perubahan progres berhasil disimpan.",
  };
}

export async function closeProgressAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (!canManageWorklist(user.role)) {
    redirectWithFeedback("error", "Anda tidak memiliki izin untuk menutup progres.", dashboardTab);
  }

  const progressId = parseRequiredString(formData.get("progressId"), "ID progres");
  const progress = await prisma.dailyProgress.findUnique({
    where: {
      id: progressId,
    },
  });

  if (!progress) {
    redirectWithFeedback("error", "Baris progres tidak ditemukan.", dashboardTab);
  }

  if (progress.canceledAt) {
    redirectWithFeedback("error", "Pekerjaan yang sudah dibatalkan tidak bisa di-closing.", dashboardTab);
  }

  const updated = await prisma.dailyProgress.update({
    where: {
      id: progress.id,
    },
    data: {
      closing: true,
      isDone: true,
      tanggalSelesai: progress.tanggalSelesai ?? startOfDay(new Date()),
    },
  });

  await syncUserKpisForDates(updated.userId, [
    progress.createdAt,
    progress.targetSelesai,
    progress.tanggalMulai,
    progress.tanggalSelesai,
    progress.tanggalRevisi,
    progress.revisiDone,
    updated.tanggalSelesai,
  ]);
  refreshDashboard();
  redirectWithFeedback("success", "Progres berhasil dipindahkan ke daftar completed.", dashboardTab);
}

export async function closeProgressInlineAction(
  progressId: string,
): Promise<CloseProgressInlineResult> {
  const user = await requireAuthenticatedUser();

  if (!canManageWorklist(user.role)) {
    return {
      ok: false,
      message: "Anda tidak memiliki izin untuk menutup progres.",
    };
  }

  const normalizedProgressId = progressId.trim();

  if (!normalizedProgressId) {
    return {
      ok: false,
      message: "ID progres wajib diisi.",
    };
  }

  const progress = await prisma.dailyProgress.findUnique({
    where: {
      id: normalizedProgressId,
    },
  });

  if (!progress) {
    return {
      ok: false,
      message: "Baris progres tidak ditemukan.",
    };
  }

  if (progress.canceledAt) {
    return {
      ok: false,
      message: "Pekerjaan yang sudah dibatalkan tidak bisa di-closing.",
    };
  }

  const updated = await prisma.dailyProgress.update({
    where: {
      id: progress.id,
    },
    data: {
      closing: true,
      isDone: true,
      tanggalSelesai: progress.tanggalSelesai ?? startOfDay(new Date()),
    },
    include: {
      user: {
        select: {
          name: true,
        },
      },
    },
  });

  await syncUserKpisForDates(updated.userId, [
    progress.createdAt,
    progress.targetSelesai,
    progress.tanggalMulai,
    progress.tanggalSelesai,
    progress.tanggalRevisi,
    progress.revisiDone,
    updated.tanggalSelesai,
  ]);
  refreshDashboard();

  return {
    ok: true,
    row: serializeManagerProgressRow(updated),
    message: "Pekerjaan berhasil dipindahkan ke daftar completed.",
  };
}

export async function cancelProgressAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (!canManageWorklist(user.role)) {
    redirectWithFeedback("error", "Anda tidak memiliki izin untuk membatalkan progres.", dashboardTab);
  }

  const progressId = parseRequiredString(formData.get("progressId"), "ID progres");
  const progress = await prisma.dailyProgress.findUnique({
    where: {
      id: progressId,
    },
  });

  if (!progress) {
    redirectWithFeedback("error", "Baris progres tidak ditemukan.", dashboardTab);
  }

  if (progress.closing) {
    redirectWithFeedback("error", "Pekerjaan yang sudah closing tidak bisa dibatalkan.", dashboardTab);
  }

  if (progress.canceledAt) {
    redirectWithFeedback("error", "Pekerjaan ini sudah dibatalkan.", dashboardTab);
  }

  const updated = await prisma.dailyProgress.update({
    where: {
      id: progress.id,
    },
    data: {
      canceledAt: new Date(),
      closing: false,
      isDone: false,
    },
  });

  await syncUserKpisForDates(updated.userId, [
    progress.createdAt,
    progress.targetSelesai,
    progress.tanggalMulai,
    progress.tanggalSelesai,
    progress.tanggalRevisi,
    progress.revisiDone,
    updated.canceledAt,
  ]);
  refreshDashboard();
  redirectWithFeedback(
    "success",
    "Pekerjaan berhasil dibatalkan dan tidak ikut masuk penilaian KPI.",
    dashboardTab,
  );
}

export async function deleteCompletedProgressAction(formData: FormData) {
  const user = await requireAuthenticatedUser();

  if (user.role !== UserRole.OWNER) {
    redirectWithFeedback("error", "Hanya Owner yang bisa menghapus pekerjaan yang sudah closing.");
  }

  const progressId = parseRequiredString(formData.get("progressId"), "ID progres");
  const progress = await prisma.dailyProgress.findUnique({
    where: {
      id: progressId,
    },
  });

  if (!progress) {
    redirectWithFeedback("error", "Baris progres tidak ditemukan.");
  }

  if (!progress.closing) {
    redirectWithFeedback("error", "Hanya pekerjaan yang sudah closing yang bisa dihapus dari recap.");
  }

  if (progress.hiddenFromDashboard) {
    redirectWithFeedback("error", "Pekerjaan ini sudah disembunyikan dari dashboard.");
  }

  await prisma.dailyProgress.update({
    where: {
      id: progress.id,
    },
    data: {
      hiddenFromDashboard: true,
    },
  });

  refreshDashboard();
  redirectWithFeedback(
    "success",
    "Pekerjaan berhasil disembunyikan dari dashboard tanpa menghapus nilai KPI yang sudah terbentuk.",
  );
}

export async function hideCompletedProgressFromDashboardAction(
  progressId: string,
): Promise<HideCompletedProgressResult> {
  const user = await requireAuthenticatedUser();

  if (user.role !== UserRole.OWNER) {
    return {
      ok: false,
      message: "Hanya Owner yang bisa menghapus pekerjaan yang sudah closing.",
    };
  }

  const normalizedProgressId = progressId.trim();

  if (!normalizedProgressId) {
    return {
      ok: false,
      message: "ID progres wajib diisi.",
    };
  }

  const progress = await prisma.dailyProgress.findUnique({
    where: {
      id: normalizedProgressId,
    },
    select: {
      id: true,
      closing: true,
      hiddenFromDashboard: true,
    },
  });

  if (!progress) {
    return {
      ok: false,
      message: "Baris progres tidak ditemukan.",
    };
  }

  if (!progress.closing) {
    return {
      ok: false,
      message: "Hanya pekerjaan yang sudah closing yang bisa dihapus dari recap.",
    };
  }

  if (progress.hiddenFromDashboard) {
    return {
      ok: false,
      message: "Pekerjaan ini sudah disembunyikan dari dashboard.",
    };
  }

  await prisma.dailyProgress.update({
    where: {
      id: progress.id,
    },
    data: {
      hiddenFromDashboard: true,
    },
  });

  refreshDashboard();

  return {
    ok: true,
    progressId: progress.id,
    message: "Pekerjaan berhasil disembunyikan dari dashboard.",
  };
}

export async function deleteAllCompletedProgressAction() {
  const user = await requireAuthenticatedUser();

  if (user.role !== UserRole.OWNER) {
    redirectWithFeedback(
      "error",
      "Hanya Owner yang bisa menyembunyikan seluruh completed work recap.",
    );
  }

  const result = await prisma.dailyProgress.updateMany({
    where: {
      closing: true,
      hiddenFromDashboard: false,
      canceledAt: null,
    },
    data: {
      hiddenFromDashboard: true,
    },
  });

  refreshDashboard();
  redirectWithFeedback(
    "success",
    result.count > 0
      ? `${result.count} item completed work recap berhasil disembunyikan dari dashboard tanpa mengubah nilai KPI.`
      : "Tidak ada completed work recap aktif yang perlu disembunyikan.",
  );
}

export async function hideAllCompletedProgressFromDashboardAction(): Promise<HideAllCompletedProgressResult> {
  const user = await requireAuthenticatedUser();

  if (user.role !== UserRole.OWNER) {
    return {
      ok: false,
      message: "Hanya Owner yang bisa menyembunyikan seluruh completed work recap.",
    };
  }

  const result = await prisma.dailyProgress.updateMany({
    where: {
      closing: true,
      hiddenFromDashboard: false,
      canceledAt: null,
    },
    data: {
      hiddenFromDashboard: true,
    },
  });

  refreshDashboard();

  return {
    ok: true,
    count: result.count,
    message:
      result.count > 0
        ? `${result.count} item completed work recap berhasil disembunyikan dari dashboard.`
        : "Tidak ada completed work recap aktif yang perlu disembunyikan.",
  };
}

export async function updateEmployeeProgressAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const employeeTab = parseEmployeeDashboardTabValue(formData.get("employeeTab"));
  const progressId = parseRequiredString(formData.get("progressId"), "ID progres");

  const progress = await prisma.dailyProgress.findUnique({
    where: {
      id: progressId,
    },
  });

  if (!progress || progress.userId !== user.id) {
    redirectWithFeedback("error", "Anda hanya bisa memperbarui progres milik Anda sendiri.");
  }

  if (progress.canceledAt) {
    redirectWithFeedback("error", "Pekerjaan yang sudah dibatalkan tidak bisa diubah.");
  }

  const tanggalSelesai = parseDateInput(formData.get("tanggalSelesai"));
  const revisiDone = parseDateInput(formData.get("revisiDone"));

  const updated = await prisma.dailyProgress.update({
    where: {
      id: progress.id,
    },
    data: {
      tanggalSelesai,
      revisiDone,
      isDone: Boolean(progress.isDone || tanggalSelesai || revisiDone),
    },
  });

  await syncUserKpisForDates(user.id, [
    progress.createdAt,
    progress.targetSelesai,
    progress.tanggalMulai,
    progress.tanggalSelesai,
    progress.tanggalRevisi,
    progress.revisiDone,
    updated.tanggalSelesai,
    updated.revisiDone,
  ]);
  refreshDashboard();
  redirectWithDashboardContext("success", "Update progres pribadi berhasil disimpan.", {
    employeeTab,
  });
}

export async function saveEmployeeAddonAction(
  _formData: FormData,
): Promise<SaveEmployeeAddonResult> {
  void _formData;
  const user = await requireAuthenticatedUser();

  if (user.role !== UserRole.KARYAWAN) {
    return {
      ok: false,
      message: "Fitur add-on hanya tersedia untuk akun karyawan.",
    };
  }

  return {
    ok: false,
    message: "Input Add On lama sudah dinonaktifkan. Gunakan tab Reimburst & Add On.",
  };
}

export async function saveFinanceAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (!canManageFinance(user.role)) {
    redirectWithFeedback("error", "Hanya Owner yang bisa mengubah data finance.", dashboardTab);
  }

  const year = parseYear(formData.get("year"));
  const netProfit = parsePositiveNumber(formData.get("netProfit"), "Net profit");
  const bonusPool = calculateBonusPool(netProfit);

  await prisma.companyFinance.upsert({
    where: {
      year,
    },
    update: {
      netProfit,
      bonusPool,
    },
    create: {
      year,
      netProfit,
      bonusPool,
    },
  });

  refreshDashboard();
  redirectWithFeedback("success", "Data finance tahunan berhasil diperbarui.", dashboardTab);
}

export async function syncCurrentMonthKpiAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (!canManageProgress(user.role)) {
    redirectWithFeedback("error", "Anda tidak memiliki izin untuk menyinkronkan KPI.", dashboardTab);
  }

  const { year, month } = getAppDateParts(new Date());
  await syncAllKpisForMonth(year, month);
  refreshDashboard();
  redirectWithFeedback("success", "Sinkron KPI bulan berjalan selesai dijalankan.", dashboardTab);
}

export async function lockKpiMonthAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const dashboardTab = parseDashboardTabValue(formData.get("dashboardTab"));

  if (user.role !== UserRole.OWNER) {
    redirectWithFeedback("error", "Hanya Owner yang bisa mengunci KPI final.", dashboardTab);
  }

  const monthSelection = parseMonthKey(formData.get("kpiMonth"), "Periode KPI");

  if (!monthSelection) {
    redirectWithFeedback("error", "Pilih periode KPI yang ingin dikunci.", dashboardTab);
  }

  const existingLock = await prisma.kpiMonthLock.findUnique({
    where: {
      year_month: {
        year: monthSelection.year,
        month: monthSelection.month,
      },
    },
    select: {
      id: true,
    },
  });

  if (existingLock) {
    refreshDashboard();
    redirectWithDashboardContext("success", "KPI periode ini sudah dikunci sebelumnya.", {
      tab: "kpi",
      params: {
        kpiMonth: monthSelection.key,
      },
    });
  }

  await syncAllKpisForMonth(monthSelection.year, monthSelection.month);

  const rowCount = await prisma.kpiMonthly.count({
    where: {
      year: monthSelection.year,
      month: monthSelection.month,
      user: await buildActiveKaryawanWhere(),
    },
  });

  if (rowCount === 0) {
    redirectWithDashboardContext(
      "error",
      "Belum ada nilai KPI untuk periode yang dipilih, jadi belum bisa dikunci.",
      {
        tab: "kpi",
        params: {
          kpiMonth: monthSelection.key,
        },
      },
    );
  }

  await prisma.kpiMonthLock.create({
    data: {
      year: monthSelection.year,
      month: monthSelection.month,
      lockedByUserId: user.id,
    },
  });

  refreshDashboard();
  redirectWithDashboardContext("success", "KPI final periode terpilih berhasil dikunci.", {
    tab: "kpi",
    params: {
      kpiMonth: monthSelection.key,
      lockedMonth: monthSelection.key,
    },
  });
}
