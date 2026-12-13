"use client";

import { useMemo, useState } from "react";

import { formatDate } from "@/lib/utils";
import type { ProgressItem } from "@/types/dashboard";

type DailyWorklistPopupProps = {
  acked: boolean;
  briefingType: "employee-worklist" | "team-worklist";
  mode: "employee" | "team";
  rows: ProgressItem[];
};

export function DailyWorklistPopup({
  acked,
  briefingType,
  mode,
  rows,
}: DailyWorklistPopupProps) {
  const [isOpen, setIsOpen] = useState(() => !acked && rows.length > 0);
  const groupedRows = useMemo(() => {
    const groups = new Map<string, ProgressItem[]>();

    rows.forEach((row) => {
      groups.set(row.name, [...(groups.get(row.name) ?? []), row]);
    });

    return Array.from(groups.entries()).sort((left, right) => left[0].localeCompare(right[0]));
  }, [rows]);

  if (!isOpen || rows.length === 0) {
    return null;
  }

  async function closePopup() {
    setIsOpen(false);

    try {
      await fetch("/api/planner/briefing-acks", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          briefingDate: new Date().toISOString(),
          briefingType,
        }),
      });
    } catch {
      // Ack akan dicoba lagi saat login berikutnya jika request gagal.
    }
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/35 p-3 sm:items-center sm:p-4">
      <section
        aria-modal="true"
        className="max-h-[84vh] w-full max-w-3xl overflow-hidden rounded-[28px] border border-line bg-white shadow-xl"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line p-5">
          <div className="min-w-0">
            <div className="ui-pill w-fit">Worklist hari ini</div>
            <h2 className="mt-3 text-2xl font-extrabold tracking-[-0.03em] text-foreground">
              {mode === "team" ? "Pekerjaan tim yang perlu dikerjakan hari ini" : "Pekerjaan Anda hari ini"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              {mode === "team"
                ? `${rows.length} pekerjaan berjalan dari ${groupedRows.length} karyawan.`
                : `${rows.length} pekerjaan aktif yang sudah bisa dikerjakan hari ini.`}
            </p>
          </div>
          <button
            aria-label="Tutup popup worklist hari ini"
            className="button-press inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-foreground transition hover:border-accent/30 hover:text-accent"
            onClick={closePopup}
            type="button"
          >
            Tutup
          </button>
        </div>

        <div className="max-h-[56vh] space-y-3 overflow-y-auto p-4 sm:p-5">
          {mode === "team"
            ? groupedRows.map(([employeeName, employeeRows]) => (
                <article className="rounded-3xl border border-line bg-surface p-4" key={employeeName}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-foreground">{employeeName}</h3>
                    <span className="rounded-full border border-pending/15 bg-pending/10 px-3 py-1 text-xs font-semibold text-pending">
                      {employeeRows.length} worklist
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {employeeRows.map((row) => (
                      <div className="rounded-2xl border border-line bg-white p-3" key={row.id}>
                        <p className="font-semibold text-foreground">{row.pekerjaan}</p>
                        <p className="mt-1 text-xs leading-5 text-muted">
                          Mulai {formatDate(row.tanggalMulai)} - Target {formatDate(row.targetSelesai)}
                        </p>
                        {row.detail ? (
                          <p
                            className="mt-2 text-xs leading-5 text-muted"
                            style={{
                              display: "-webkit-box",
                              WebkitBoxOrient: "vertical",
                              WebkitLineClamp: 2,
                              overflow: "hidden",
                            }}
                          >
                            {row.detail}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </article>
              ))
            : rows.map((row) => (
                <article className="rounded-3xl border border-line bg-surface p-4" key={row.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-foreground">{row.pekerjaan}</h3>
                      <p className="mt-1 text-sm text-muted">
                        Mulai {formatDate(row.tanggalMulai)} - Target {formatDate(row.targetSelesai)}
                      </p>
                    </div>
                    <span className="rounded-full border border-pending/15 bg-pending/10 px-3 py-1 text-xs font-semibold text-pending">
                      Berjalan
                    </span>
                  </div>
                  {row.detail ? (
                    <p className="mt-3 whitespace-pre-wrap break-words rounded-2xl border border-line bg-white p-3 text-sm leading-6 text-muted">
                      {row.detail}
                    </p>
                  ) : null}
                </article>
              ))}
        </div>

        <div className="flex flex-col gap-3 border-t border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <p className="text-xs leading-5 text-muted">
            Popup ini muncul sekali per hari setelah login, lalu tersimpan saat ditutup.
          </p>
          <button
            className="button-press ui-button-primary inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold"
            onClick={closePopup}
            type="button"
          >
            Saya mengerti
          </button>
        </div>
      </section>
    </div>
  );
}
