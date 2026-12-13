"use server";

import { UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthenticatedUser } from "@/lib/auth";
import { createPaymentReceipt } from "@/lib/payment-receipts";
import { parseDateInput } from "@/lib/utils";

function parseRequiredString(value: FormDataEntryValue | null, fieldLabel: string) {
  const normalized = String(value ?? "").trim();

  if (!normalized) {
    throw new Error(`${fieldLabel} wajib diisi.`);
  }

  return normalized;
}

function parseOptionalString(value: FormDataEntryValue | null, maxLength: number, fieldLabel: string) {
  const normalized = String(value ?? "").trim();

  if (normalized.length > maxLength) {
    throw new Error(`${fieldLabel} maksimal ${maxLength} karakter.`);
  }

  return normalized || null;
}

function redirectBack(type: "success" | "error", message: string, returnSearch: string | null): never {
  const params = new URLSearchParams(returnSearch ?? "");
  params.set("feedbackType", type);
  params.set("feedbackMessage", message);
  params.set("feedbackAt", Date.now().toString());
  redirect(`/payments?${params.toString()}`);
}

export async function createWeeklyPaymentReceiptAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const returnSearch = parseOptionalString(formData.get("returnSearch"), 3000, "Konteks halaman");

  if (user.role !== UserRole.OWNER && user.role !== UserRole.ADMIN) {
    redirectBack("error", "Anda tidak memiliki akses ke pusat pembayaran.", returnSearch);
  }

  let receiptId = "";

  try {
    const employeeId = parseRequiredString(formData.get("employeeId"), "Karyawan");
    const periodStart = parseDateInput(formData.get("periodStart"));
    const periodEnd = parseDateInput(formData.get("periodEnd"));
    const transferDate = parseDateInput(formData.get("transferDate"));
    const paymentMethod = parseRequiredString(formData.get("paymentMethod"), "Metode pembayaran");
    const referenceNumber = parseOptionalString(
      formData.get("referenceNumber"),
      120,
      "Nomor referensi",
    );
    const note = parseOptionalString(formData.get("paymentNote"), 1000, "Catatan pembayaran");
    const selectedItemKeys = formData
      .getAll("selectedItemKey")
      .map((value) => String(value).trim())
      .filter(Boolean);
    const selectedBillingSubmissionIds = selectedItemKeys
      .filter((key) => key.startsWith("billing:"))
      .map((key) => key.slice("billing:".length));
    const selectedAttendanceIds = selectedItemKeys
      .filter((key) => key.startsWith("overtime:"))
      .map((key) => key.slice("overtime:".length));

    if (!periodStart || !periodEnd || periodEnd.getTime() < periodStart.getTime()) {
      throw new Error("Periode pembayaran belum valid.");
    }

    if (!transferDate) {
      throw new Error("Tanggal transfer belum valid.");
    }

    if (selectedBillingSubmissionIds.length === 0 && selectedAttendanceIds.length === 0) {
      throw new Error("Pilih minimal satu item yang siap dibayar.");
    }

    const receipt = await createPaymentReceipt({
      ownerId: user.id,
      ownerRole: user.role,
      employeeId,
      startDate: periodStart,
      endDate: periodEnd,
      selectedBillingSubmissionIds,
      selectedAttendanceIds,
      transferDate,
      paymentMethod,
      referenceNumber,
      note,
    });

    receiptId = receipt.id;
  } catch (error) {
    const message =
      error instanceof Error && error.message === "SELECTED_ITEMS_CHANGED"
        ? "Data berubah sejak halaman dibuka. Muat ulang halaman lalu cek item yang dipilih."
        : error instanceof Error && error.message === "NO_ELIGIBLE_ITEMS"
          ? "Tidak ada item terpilih yang masih memenuhi syarat pembayaran."
          : error instanceof Error && error.message === "ONLY_OWNER"
            ? "Hanya Owner/Admin yang bisa mengonfirmasi pembayaran."
            : error instanceof Error
              ? error.message
              : "Pembayaran belum berhasil diproses.";

    console.error("[payment-center] create receipt failed", error);
    redirectBack("error", message, returnSearch);
  }

  revalidatePath("/payments");
  revalidatePath("/dashboard");
  revalidatePath("/reimburst-addon");
  redirect(`/api/payment-receipts/${receiptId}/pdf`);
}
