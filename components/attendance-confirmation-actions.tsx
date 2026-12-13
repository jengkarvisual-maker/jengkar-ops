"use client";

import { useRef, useState } from "react";

import { checkInAction, checkOutAction, markOffAction } from "@/app/dashboard/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import { BILLING_BRAND_OPTIONS } from "@/lib/billing-submissions";

type AttendanceConfirmationAction = "check-in" | "check-out" | null;

type AttendanceConfirmationActionsProps = {
  checkInText: string;
  checkOutText: string;
  hasCheckedIn: boolean;
  hasCheckedOut: boolean;
  isOff: boolean;
  scheduleLabel: string;
  statusLabel: string;
  statusTone: "default" | "success" | "warning" | "pending";
};

function toneClass(tone: AttendanceConfirmationActionsProps["statusTone"]) {
  if (tone === "success") return "border-success/15 bg-success/10 text-success";
  if (tone === "warning") return "border-warning/15 bg-warning/10 text-warning";
  if (tone === "pending") return "border-pending/15 bg-pending/10 text-pending";
  return "border-line bg-white text-foreground";
}

function StatusChip({
  label,
  tone,
}: {
  label: string;
  tone: AttendanceConfirmationActionsProps["statusTone"];
}) {
  return (
    <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${toneClass(tone)}`}>
      {label}
    </span>
  );
}

function buttonClass(tone: "dark" | "light" | "success" = "dark") {
  if (tone === "light") {
    return "button-press ui-button-secondary disabled:cursor-not-allowed disabled:opacity-50";
  }

  if (tone === "success") {
    return "button-press inline-flex h-11 items-center justify-center rounded-full bg-success px-4 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
  }

  return "button-press ui-button-primary disabled:cursor-not-allowed disabled:opacity-50";
}

export function AttendanceConfirmationActions({
  checkInText,
  checkOutText,
  hasCheckedIn,
  hasCheckedOut,
  isOff,
  scheduleLabel,
  statusLabel,
  statusTone,
}: AttendanceConfirmationActionsProps) {
  const checkInFormRef = useRef<HTMLFormElement>(null);
  const checkOutFormRef = useRef<HTMLFormElement>(null);
  const [openAction, setOpenAction] = useState<AttendanceConfirmationAction>(null);
  const [submittingAction, setSubmittingAction] = useState<AttendanceConfirmationAction>(null);
  const [overtimeWorkBrand, setOvertimeWorkBrand] = useState("");
  const [overtimeWorkDescription, setOvertimeWorkDescription] = useState("");

  const checkInDisabled = (hasCheckedIn && !isOff) || submittingAction !== null;
  const checkOutDisabled = !hasCheckedIn || hasCheckedOut || isOff || submittingAction !== null;
  const offDisabled = hasCheckedIn || submittingAction !== null;

  function openConfirmation(action: Exclude<AttendanceConfirmationAction, null>) {
    if ((action === "check-in" && checkInDisabled) || (action === "check-out" && checkOutDisabled)) {
      return;
    }

    setOpenAction(action);
  }

  function closeConfirmation() {
    if (submittingAction) {
      return;
    }

    setOpenAction(null);
  }

  function submitConfirmedAction() {
    if (!openAction) {
      return;
    }

    setSubmittingAction(openAction);
    setOpenAction(null);

    if (openAction === "check-in") {
      checkInFormRef.current?.requestSubmit();
      return;
    }

    checkOutFormRef.current?.requestSubmit();
  }

  const confirmTitle = openAction === "check-in" ? "Konfirmasi check-in" : "Konfirmasi check-out";
  const confirmDescription =
    openAction === "check-in"
      ? "Apakah Anda yakin ingin check-in sekarang? Waktu masuk akan dicatat sesuai jam saat ini."
      : "Apakah Anda yakin ingin check-out sekarang? Waktu pulang akan dicatat sesuai jam saat ini.";
  const confirmButtonLabel = openAction === "check-in" ? "Ya, check-in" : "Ya, check-out";

  return (
    <>
      <form action={checkInAction} className="hidden" ref={checkInFormRef} />
      <form action={checkOutAction} className="hidden" ref={checkOutFormRef}>
        <input name="overtimeWorkBrand" type="hidden" value={overtimeWorkBrand} />
        <input name="overtimeWorkDescription" type="hidden" value={overtimeWorkDescription} />
      </form>

      <div className="grid gap-4 lg:grid-cols-[0.42fr_0.58fr]">
        <article className="rounded-[24px] border border-line bg-surface p-5">
          <div className="inline-flex rounded-full border border-accent/15 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">Jadwal hari ini</div>
          <p className="mt-4 text-2xl font-semibold text-foreground">{scheduleLabel}</p>
          <p className="mt-2 text-sm leading-7 text-muted">Gunakan tombol di samping untuk mencatat check-in, check-out, atau OFF. Status hari ini ikut mempengaruhi disiplin pada KPI bulanan.</p>
        </article>
        <article className="rounded-[24px] border border-line bg-surface p-5">
          <div className="flex flex-wrap gap-3">
            <button
              className={buttonClass("dark")}
              disabled={checkInDisabled}
              onClick={() => openConfirmation("check-in")}
              type="button"
            >
              {submittingAction === "check-in" ? "Check-in..." : "Check-in"}
            </button>
            <button
              className={buttonClass("success")}
              disabled={checkOutDisabled}
              onClick={() => openConfirmation("check-out")}
              type="button"
            >
              {submittingAction === "check-out" ? "Check-out..." : "Check-out"}
            </button>
            <form action={markOffAction}>
              <FormSubmitButton
                className={buttonClass("light")}
                disabled={offDisabled}
                pendingLabel="Menyimpan..."
              >
                OFF
              </FormSubmitButton>
            </form>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <StatusChip label={statusLabel} tone={statusTone} />
            <span className="text-sm text-muted">Check-in: {checkInText}</span>
            <span className="text-sm text-muted">Check-out: {checkOutText}</span>
          </div>
        </article>
      </div>

      {openAction ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 px-4 py-6">
          <div
            aria-describedby="attendance-confirmation-description"
            aria-labelledby="attendance-confirmation-title"
            aria-modal="true"
            className="ui-panel w-full max-w-md p-5 md:p-6"
            role="dialog"
          >
            <div className="space-y-3">
              <div className="inline-flex rounded-full border border-accent/15 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
                Attendance confirmation
              </div>
              <div>
                <h3 id="attendance-confirmation-title" className="text-xl font-bold text-foreground">
                  {confirmTitle}
                </h3>
                <p
                  className="mt-2 text-sm leading-7 text-muted"
                  id="attendance-confirmation-description"
                >
                  {confirmDescription}
                </p>
              </div>
            </div>

            {openAction === "check-out" ? (
              <div className="mt-5 space-y-4 rounded-[20px] border border-line bg-surface p-4">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Konfirmasi Check-out & Pengajuan Lembur
                  </p>
                  <p className="mt-1 text-xs leading-6 text-muted">
                    Jika check-out ini terdeteksi lembur oleh sistem, brand penanggung dan keterangan akan wajib tersimpan.
                  </p>
                </div>
                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Brand Penanggung Lembur</span>
                  <select
                    className="ui-select"
                    onChange={(event) => setOvertimeWorkBrand(event.currentTarget.value)}
                    value={overtimeWorkBrand}
                  >
                    <option value="">Pilih brand jika lembur</option>
                    {BILLING_BRAND_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Keterangan Pekerjaan Lembur</span>
                  <textarea
                    className="ui-textarea min-h-24"
                    maxLength={1000}
                    onChange={(event) => setOvertimeWorkDescription(event.currentTarget.value)}
                    placeholder="Contoh: Editing konten Sunsetfalls"
                    value={overtimeWorkDescription}
                  />
                </label>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                className={buttonClass("light")}
                disabled={submittingAction !== null}
                onClick={closeConfirmation}
                type="button"
              >
                Batal
              </button>
              <button
                className={buttonClass(openAction === "check-out" ? "success" : "dark")}
                disabled={submittingAction !== null}
                onClick={submitConfirmedAction}
                type="button"
              >
                {confirmButtonLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
