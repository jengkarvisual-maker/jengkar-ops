"use client";

import { useRef, useState } from "react";

const ACCEPTED_EVIDENCE_TYPES = ".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf";
const MAX_UPLOAD_MB = Number(process.env.NEXT_PUBLIC_GOOGLE_DRIVE_MAX_UPLOAD_MB ?? "10");
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export function EvidenceFileInput() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-2 rounded-2xl border border-line bg-surface p-4">
      <label className="space-y-2 text-sm font-semibold text-foreground">
        <span>Upload bukti langsung</span>
        <input
          accept={ACCEPTED_EVIDENCE_TYPES}
          className="block w-full rounded-2xl border border-line bg-white px-4 py-3 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-foreground file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
          name="evidenceFile"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            setError(null);

            if (!file) {
              setFileName(null);
              return;
            }

            if (!ALLOWED_TYPES.has(file.type)) {
              event.target.value = "";
              setFileName(null);
              setError("Format file belum didukung. Gunakan JPG, JPEG, PNG, WEBP, atau PDF.");
              return;
            }

            if (file.size > MAX_UPLOAD_BYTES) {
              event.target.value = "";
              setFileName(null);
              setError(`Ukuran file terlalu besar. Maksimal ${MAX_UPLOAD_MB} MB.`);
              return;
            }

            setFileName(file.name);
          }}
          ref={inputRef}
          type="file"
        />
      </label>
      <p className="text-xs leading-5 text-muted">
        Opsional. Jika dipilih, file akan diunggah ke Google Drive saat form disimpan.
      </p>
      {fileName ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success/15 bg-success/10 px-3 py-2 text-xs text-success">
          <span className="break-all font-semibold">File dipilih: {fileName}</span>
          <button
            className="rounded-full border border-success/20 bg-white px-3 py-1 font-semibold text-success"
            onClick={() => {
              if (inputRef.current) inputRef.current.value = "";
              setFileName(null);
              setError(null);
            }}
            type="button"
          >
            Batalkan file
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="rounded-xl border border-warning/15 bg-warning/10 px-3 py-2 text-xs font-semibold text-warning">
          {error}
        </p>
      ) : null}
    </div>
  );
}
