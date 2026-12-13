"use server";

import {
  AddonWorkType,
  BillingBrand,
  BillingSubmissionStatus,
  BillingSubmissionType,
  CancellationReason,
  TelegramDeliveryStatus,
  UserRole,
} from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  buildAddonTelegramMessage,
  buildBillingCancellationTelegramMessage,
  buildReimbursementTelegramMessage,
  calculateAddonSubmissionTotal,
  getAddonWorkRate,
  isAddonWorkType,
  isBillingBrand,
  isBillingSubmissionType,
  sendBillingSubmissionTelegram,
} from "@/lib/billing-submissions";
import { requireAuthenticatedUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseDateInput } from "@/lib/utils";

export type SubmitBillingSubmissionState = {
  error: string | null;
  success: string | null;
  warning: string | null;
  resetToken: string | null;
};

function refreshBillingPages() {
  revalidatePath("/reimburst-addon");
  revalidatePath("/dashboard");
}

function readReturnToPath(formData: FormData) {
  const returnTo = String(formData.get("returnTo") ?? "").trim();

  if (!returnTo.startsWith("/reimburst-addon")) {
    return "/reimburst-addon";
  }

  return returnTo;
}

function parsePositiveMoneyValue(value: FormDataEntryValue | null) {
  const normalized = String(value ?? "").replace(/[^\d]/g, "");

  if (!normalized) {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parsePositiveInteger(value: FormDataEntryValue | null) {
  const normalized = String(value ?? "").trim();

  if (!normalized) {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function canManageBilling(role: UserRole) {
  return role === UserRole.OWNER || role === UserRole.ADMIN;
}

function isCancellationReason(value: string): value is CancellationReason {
  return Object.values(CancellationReason).includes(value as CancellationReason);
}

function sanitizeRequiredNote(value: FormDataEntryValue | null) {
  const note = String(value ?? "").replace(/\s+/g, " ").trim();
  return note.length > 0 && note.length <= 2000 ? note : null;
}

function getBillingAmount(input: {
  billingType: BillingSubmissionType;
  reimbursementAmount: number | null;
  addonTotal: number | null;
}) {
  return input.billingType === BillingSubmissionType.REIMBURSEMENT
    ? input.reimbursementAmount ?? 0
    : input.addonTotal ?? 0;
}

export async function submitBillingSubmissionAction(
  _previousState: SubmitBillingSubmissionState,
  formData: FormData,
): Promise<SubmitBillingSubmissionState> {
  const user = await requireAuthenticatedUser();
  const submissionKey = String(formData.get("submissionKey") ?? "").trim();
  const billingTypeValue = String(formData.get("billingType") ?? "").trim();
  const transactionDate = parseDateInput(formData.get("transactionDate"));
  const brandValue = String(formData.get("brand") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!submissionKey || submissionKey.length < 8) {
    return {
      error: "Token submit belum valid. Coba muat ulang form lalu kirim lagi.",
      success: null,
      warning: null,
      resetToken: null,
    };
  }

  if (!isBillingSubmissionType(billingTypeValue)) {
    return {
      error: "Jenis tagihan wajib dipilih.",
      success: null,
      warning: null,
      resetToken: null,
    };
  }

  if (!transactionDate) {
    return {
      error: "Tanggal transaksi belum valid.",
      success: null,
      warning: null,
      resetToken: null,
    };
  }

  if (!isBillingBrand(brandValue)) {
    return {
      error: "Keperluan Brand wajib dipilih.",
      success: null,
      warning: null,
      resetToken: null,
    };
  }

  if (!description || description.length > 2000) {
    return {
      error: "Keterangan transaksi wajib diisi dan maksimal 2000 karakter.",
      success: null,
      warning: null,
      resetToken: null,
    };
  }

  const existingSubmission = await prisma.billingSubmission.findUnique({
    where: {
      submissionKey,
    },
    select: {
      id: true,
      userId: true,
      telegramStatus: true,
    },
  });

  if (existingSubmission) {
    if (existingSubmission.userId !== user.id) {
      return {
        error: "Token submit ini tidak valid untuk akun yang sedang login.",
        success: null,
        warning: null,
        resetToken: null,
      };
    }

    return {
      error: null,
      success:
        existingSubmission.telegramStatus === TelegramDeliveryStatus.FAILED
          ? "Data sebelumnya sudah tersimpan, tetapi notifikasi Telegram belum terkirim."
          : "Data sebelumnya sudah tersimpan.",
      warning:
        existingSubmission.telegramStatus === TelegramDeliveryStatus.FAILED
          ? "Submission duplikat tidak dibuat ulang."
          : null,
      resetToken: submissionKey,
    };
  }

  if (billingTypeValue === BillingSubmissionType.REIMBURSEMENT) {
    const reimbursementAmount = parsePositiveMoneyValue(formData.get("reimbursementAmount"));

    if (!reimbursementAmount) {
      return {
        error: "Nominal Reimburst harus berupa angka lebih besar dari Rp 0.",
        success: null,
        warning: null,
        resetToken: null,
      };
    }

    const created = await prisma.billingSubmission.create({
      data: {
        submissionKey,
        userId: user.id,
        billingType: BillingSubmissionType.REIMBURSEMENT,
        transactionDate,
        reimbursementAmount,
        brand: brandValue as BillingBrand,
        description,
      },
    });

    const telegramResult = await sendBillingSubmissionTelegram(
      buildReimbursementTelegramMessage({
        name: user.name,
        transactionDate,
        reimbursementAmount,
        brand: brandValue as BillingBrand,
        description,
        submittedAt: created.createdAt,
      }),
    );

    await prisma.billingSubmission.update({
      where: {
        id: created.id,
      },
      data: telegramResult.ok
        ? {
            telegramStatus: TelegramDeliveryStatus.SENT,
            telegramSentAt: new Date(),
            telegramError: null,
          }
        : {
            telegramStatus: TelegramDeliveryStatus.FAILED,
            telegramError: telegramResult.errorMessage,
          },
    });

    refreshBillingPages();

    return telegramResult.ok
      ? {
          error: null,
          success: "Data berhasil dikirim.",
          warning: null,
          resetToken: submissionKey,
        }
      : {
          error: null,
          success: "Data berhasil disimpan.",
          warning: "Data berhasil disimpan, tetapi notifikasi Telegram gagal dikirim.",
          resetToken: submissionKey,
        };
  }

  const addonWorkTypeValue = String(formData.get("addonWorkType") ?? "").trim();
  const addonQuantity = parsePositiveInteger(formData.get("addonQuantity"));

  if (!isAddonWorkType(addonWorkTypeValue)) {
    return {
      error: "Jenis pekerjaan Add On wajib dipilih.",
      success: null,
      warning: null,
      resetToken: null,
    };
  }

  if (!addonQuantity) {
    return {
      error: "Jumlah pekerjaan Add On harus berupa bilangan bulat lebih besar dari 0.",
      success: null,
      warning: null,
      resetToken: null,
    };
  }

  const addonUnitRate = getAddonWorkRate(addonWorkTypeValue as AddonWorkType);
  const addonTotal = calculateAddonSubmissionTotal(
    addonWorkTypeValue as AddonWorkType,
    addonQuantity,
  );

  const created = await prisma.billingSubmission.create({
    data: {
      submissionKey,
      userId: user.id,
      billingType: BillingSubmissionType.ADD_ON,
      transactionDate,
      addonWorkType: addonWorkTypeValue as AddonWorkType,
      addonQuantity,
      addonUnitRate,
      addonTotal,
      brand: brandValue as BillingBrand,
      description,
    },
  });

  const telegramResult = await sendBillingSubmissionTelegram(
    buildAddonTelegramMessage({
      name: user.name,
      transactionDate,
      brand: brandValue as BillingBrand,
      addonType: addonWorkTypeValue as AddonWorkType,
      quantity: addonQuantity,
      submittedAt: created.createdAt,
      description,
    }),
  );

  await prisma.billingSubmission.update({
    where: {
      id: created.id,
    },
    data: telegramResult.ok
      ? {
          telegramStatus: TelegramDeliveryStatus.SENT,
          telegramSentAt: new Date(),
          telegramError: null,
        }
      : {
          telegramStatus: TelegramDeliveryStatus.FAILED,
          telegramError: telegramResult.errorMessage,
        },
  });

  refreshBillingPages();

  return telegramResult.ok
    ? {
        error: null,
        success: "Data berhasil dikirim.",
        warning: null,
        resetToken: submissionKey,
      }
    : {
        error: null,
        success: "Data berhasil disimpan.",
        warning: "Data berhasil disimpan, tetapi notifikasi Telegram gagal dikirim.",
        resetToken: submissionKey,
      };
}

export async function markBillingSubmissionPaidAction(formData: FormData) {
  const user = await requireAuthenticatedUser();

  if (!canManageBilling(user.role)) {
    redirect(readReturnToPath(formData));
  }

  const submissionId = String(formData.get("submissionId") ?? "").trim();

  if (!submissionId) {
    redirect(readReturnToPath(formData));
  }

  const submission = await prisma.billingSubmission.findFirst({
    where: {
      id: submissionId,
      user: {
        role: UserRole.KARYAWAN,
      },
    },
    select: {
      id: true,
      isPaid: true,
      status: true,
    },
  });

  if (submission && !submission.isPaid && submission.status !== BillingSubmissionStatus.CANCELED) {
    await prisma.billingSubmission.update({
      where: {
        id: submissionId,
      },
      data: {
        isPaid: true,
        paidAt: new Date(),
        paidByUserId: user.id,
      },
    });
  }

  refreshBillingPages();
  redirect(readReturnToPath(formData));
}

export async function cancelBillingSubmissionAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const returnTo = readReturnToPath(formData);

  if (!canManageBilling(user.role)) {
    redirect(returnTo);
  }

  const submissionId = String(formData.get("submissionId") ?? "").trim();
  const reasonValue = String(formData.get("cancellationReason") ?? "").trim();
  const cancellationNote = sanitizeRequiredNote(formData.get("cancellationNote"));
  const duplicateOfSubmissionId = String(formData.get("duplicateOfSubmissionId") ?? "").trim() || null;

  if (!submissionId || !isCancellationReason(reasonValue) || !cancellationNote) {
    redirect(returnTo);
  }

  const canceledAt = new Date();
  const cancellationResult = await prisma.$transaction(async (tx) => {
    const submission = await tx.billingSubmission.findFirst({
      where: {
        id: submissionId,
        user: {
          role: UserRole.KARYAWAN,
        },
      },
      include: {
        user: {
          select: {
            name: true,
          },
        },
        paymentReceiptItem: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!submission) {
      throw new Error("SUBMISSION_NOT_FOUND");
    }

    if (submission.isPaid || submission.paymentReceiptItem || submission.status === BillingSubmissionStatus.CANCELED) {
      throw new Error("SUBMISSION_NOT_CANCELABLE");
    }

    const beforePayload = {
      status: submission.status,
      isPaid: submission.isPaid,
      canceledAt: submission.canceledAt?.toISOString() ?? null,
      cancellationReason: submission.cancellationReason,
      cancellationNote: submission.cancellationNote,
    };

    const updated = await tx.billingSubmission.update({
      where: {
        id: submission.id,
      },
      data: {
        status: BillingSubmissionStatus.CANCELED,
        canceledAt,
        canceledByUserId: user.id,
        cancellationReason: reasonValue,
        cancellationNote,
        duplicateOfSubmissionId:
          reasonValue === CancellationReason.DUPLICATE ? duplicateOfSubmissionId : null,
        cancellationTelegramStatus: TelegramDeliveryStatus.PENDING,
        hiddenFromOwner: false,
        hiddenFromEmployee: false,
      },
      include: {
        user: {
          select: {
            name: true,
          },
        },
      },
    });

    await tx.billingSubmissionAuditLog.create({
      data: {
        billingSubmissionId: submission.id,
        actorUserId: user.id,
        actorRole: user.role,
        action: "BILLING_SUBMISSION_CANCELED",
        reason: reasonValue,
        beforePayload,
        afterPayload: {
          status: updated.status,
          canceledAt: updated.canceledAt?.toISOString() ?? null,
          canceledByUserId: user.id,
          cancellationReason: updated.cancellationReason,
          cancellationNote: updated.cancellationNote,
          duplicateOfSubmissionId: updated.duplicateOfSubmissionId,
        },
      },
    });

    return updated;
  });

  if (cancellationResult.cancellationTelegramStatus === TelegramDeliveryStatus.PENDING) {
    const telegramResult = await sendBillingSubmissionTelegram(
      buildBillingCancellationTelegramMessage({
        name: cancellationResult.user.name,
        billingType: cancellationResult.billingType,
        transactionDate: cancellationResult.transactionDate,
        brand: cancellationResult.brand,
        amount: getBillingAmount(cancellationResult),
        reason: reasonValue,
        note: cancellationNote,
        canceledByName: user.name,
        canceledAt,
      }),
    );

    await prisma.billingSubmission.update({
      where: {
        id: cancellationResult.id,
      },
      data: telegramResult.ok
        ? {
            cancellationTelegramStatus: TelegramDeliveryStatus.SENT,
            cancellationTelegramSentAt: new Date(),
            cancellationTelegramError: null,
          }
        : {
            cancellationTelegramStatus: TelegramDeliveryStatus.FAILED,
            cancellationTelegramError: telegramResult.errorMessage,
          },
    });
  }

  refreshBillingPages();
  redirect(returnTo);
}

export async function hideBillingSubmissionFromOwnerAction(formData: FormData) {
  const user = await requireAuthenticatedUser();

  if (user.role !== UserRole.OWNER) {
    redirect(readReturnToPath(formData));
  }

  const submissionId = String(formData.get("submissionId") ?? "").trim();

  if (!submissionId) {
    redirect(readReturnToPath(formData));
  }

  const submission = await prisma.billingSubmission.findFirst({
    where: {
      id: submissionId,
      user: {
        role: UserRole.KARYAWAN,
      },
    },
    select: {
      id: true,
      isPaid: true,
      hiddenFromOwner: true,
    },
  });

  if (submission?.isPaid && !submission.hiddenFromOwner) {
    await prisma.billingSubmission.update({
      where: {
        id: submissionId,
      },
      data: {
        hiddenFromOwner: true,
        hiddenFromOwnerAt: new Date(),
      },
    });
  }

  refreshBillingPages();
  redirect(readReturnToPath(formData));
}

export async function hideBillingSubmissionFromEmployeeAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const submissionId = String(formData.get("submissionId") ?? "").trim();

  if (!submissionId) {
    redirect(readReturnToPath(formData));
  }

  const submission = await prisma.billingSubmission.findFirst({
    where: {
      id: submissionId,
      userId: user.id,
    },
    select: {
      id: true,
      isPaid: true,
      telegramStatus: true,
      hiddenFromEmployee: true,
    },
  });

  if (
    submission &&
    submission.isPaid &&
    submission.telegramStatus === TelegramDeliveryStatus.SENT &&
    !submission.hiddenFromEmployee
  ) {
    await prisma.billingSubmission.update({
      where: {
        id: submissionId,
      },
      data: {
        hiddenFromEmployee: true,
        hiddenFromEmployeeAt: new Date(),
      },
    });
  }

  refreshBillingPages();
  redirect(readReturnToPath(formData));
}
