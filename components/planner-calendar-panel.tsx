"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  X,
} from "lucide-react";

import { formatDate, formatDateInput, getAppDateParts } from "@/lib/utils";
import type { PlannerCalendarDashboardItem } from "@/types/dashboard";

type Props = {
  items: PlannerCalendarDashboardItem[];
  title?: string;
  description?: string;
  liveSync?: boolean;
};

type ApiResponse = {
  items: PlannerCalendarDashboardItem[];
  version: {
    version: string;
    start: string;
    end: string;
  };
};

function normalizeDate(value: Date | string) {
  return value instanceof Date ? value : new Date(value);
}

function colorFor(item: PlannerCalendarDashboardItem) {
  if (item.brandColor && /^#[0-9a-f]{6}$/i.test(item.brandColor)) return item.brandColor;
  return "#111111";
}

function serializeRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 30);
  return {
    start: formatDateInput(start),
    end: formatDateInput(end),
  };
}

function monthKey(date: Date) {
  const { year, month } = getAppDateParts(date);
  return `${year}-${`${month}`.padStart(2, "0")}`;
}

function monthLabel(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    timeZone: "Asia/Jakarta",
    year: "numeric",
  }).format(date);
}

function buildMonthDays(monthDate: Date) {
  const { year, month } = getAppDateParts(monthDate);
  const firstDate = new Date(Date.UTC(year, month - 1, 1));
  const lastDate = new Date(Date.UTC(year, month, 0));
  const leadingBlankCount = (firstDate.getUTCDay() + 6) % 7;
  const days: Array<Date | null> = Array.from({ length: leadingBlankCount }, () => null);

  for (let day = 1; day <= lastDate.getUTCDate(); day += 1) {
    days.push(new Date(Date.UTC(year, month - 1, day)));
  }

  while (days.length % 7 !== 0) {
    days.push(null);
  }

  return days;
}

export function PlannerCalendarPanel({
  items,
  title = "Kalender Planner",
  description = "Agenda dari planner.rumahjengkar.com ditampilkan read-only dari mirror OPS.",
  liveSync = true,
}: Props) {
  const [calendarItems, setCalendarItems] = useState(items);
  const [version, setVersion] = useState<string | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  });
  const range = useMemo(() => serializeRange(), []);

  useEffect(() => {
    if (!liveSync) return;

    let isMounted = true;

    async function fetchCalendar() {
      const response = await fetch(`/api/planner/calendar?start=${range.start}&end=${range.end}`, {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as ApiResponse;
      if (!isMounted) return;
      setCalendarItems(data.items);
      setVersion(data.version.version);
    }

    void fetchCalendar();

    const interval = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;

      const response = await fetch(`/api/planner/calendar/version?start=${range.start}&end=${range.end}`, {
        cache: "no-store",
      });
      if (!response.ok) return;

      const latest = (await response.json()) as ApiResponse["version"];
      if (!isMounted) return;

      if (!version || latest.version !== version) {
        void fetchCalendar();
      }
    }, 5000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, [liveSync, range.end, range.start, version]);

  const groupedItems = useMemo(() => {
    const rows = new Map<string, PlannerCalendarDashboardItem[]>();

    calendarItems.forEach((item) => {
      const dateKey = formatDateInput(normalizeDate(item.eventDate));
      rows.set(dateKey, [...(rows.get(dateKey) ?? []), item]);
    });

    return rows;
  }, [calendarItems]);

  const monthDays = useMemo(() => buildMonthDays(visibleMonth), [visibleMonth]);
  const availableMonthKeys = useMemo(() => {
    const keys = new Set<string>([monthKey(new Date())]);
    calendarItems.forEach((item) => keys.add(monthKey(normalizeDate(item.eventDate))));
    return Array.from(keys).sort();
  }, [calendarItems]);
  const currentMonthKey = monthKey(visibleMonth);
  const selectedDayItems = selectedDateKey ? groupedItems.get(selectedDateKey) ?? [] : [];
  const selectedDate = selectedDateKey ? new Date(`${selectedDateKey}T00:00:00`) : null;
  const todayKey = formatDateInput(new Date());

  function moveMonth(direction: -1 | 1) {
    setVisibleMonth((current) => {
      const { year, month } = getAppDateParts(current);
      return new Date(Date.UTC(year, month - 1 + direction, 1));
    });
  }

  return (
    <section className="ui-panel overflow-hidden p-4 sm:p-5">
      <div className="flex flex-col gap-3 border-b border-line/80 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="ui-icon-tile mt-0.5 shrink-0 text-accent">
            <CalendarDays aria-hidden="true" size={19} strokeWidth={2.1} />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-bold text-foreground">{title}</p>
            <p className="mt-1 max-w-3xl text-sm text-muted">{description}</p>
          </div>
        </div>
        <span className="w-fit rounded-full border border-success/15 bg-success/10 px-3 py-1 text-xs font-semibold text-success">
          Planner {"->"} OPS
        </span>
      </div>

      <div className="mt-4">
        {calendarItems.length ? (
          <div className="mx-auto max-w-4xl rounded-[20px] border border-line/80 bg-surface/65 p-2.5 sm:p-3">
            <div className="mb-2 flex items-center justify-between gap-3 px-1">
              <button
                className="button-press flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-panel text-foreground shadow-subtle transition hover:border-accent/30 hover:text-accent"
                type="button"
                onClick={() => moveMonth(-1)}
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft aria-hidden="true" size={18} />
              </button>
              <div className="text-center">
                <p className="text-sm font-bold capitalize text-foreground sm:text-base">{monthLabel(visibleMonth)}</p>
                <p className="text-xs text-muted">{calendarItems.length} agenda tersinkron</p>
              </div>
              <button
                className="button-press flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-panel text-foreground shadow-subtle transition hover:border-accent/30 hover:text-accent"
                type="button"
                onClick={() => moveMonth(1)}
                aria-label="Bulan berikutnya"
              >
                <ChevronRight aria-hidden="true" size={18} />
              </button>
            </div>
            {availableMonthKeys.length > 1 ? (
              <div className="mb-2 flex justify-center gap-2 overflow-x-auto pb-1">
                {availableMonthKeys.map((key) => (
                  <button
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                      key === currentMonthKey
                        ? "border-sidebar bg-sidebar text-white"
                        : "border-line bg-panel text-muted"
                    }`}
                    key={key}
                    type="button"
                    onClick={() => {
                      const [year, month] = key.split("-").map(Number);
                      setVisibleMonth(new Date(Date.UTC(year, month - 1, 1)));
                    }}
                  >
                    {key}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-muted sm:gap-1.5 sm:text-[11px]">
              {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((day) => (
                <div className="py-1.5" key={day}>{day}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {monthDays.map((date, index) => {
                if (!date) {
                  return <div aria-hidden="true" className="h-12 rounded-xl sm:h-14 lg:h-16" key={`blank-${index}`} />;
                }

                const dateKey = formatDateInput(date);
                const dayItems = groupedItems.get(dateKey) ?? [];
                const hasItems = dayItems.length > 0;
                const isToday = dateKey === todayKey;

                return (
                  <button
                    className={`button-press h-12 overflow-hidden rounded-xl border p-1.5 text-left transition sm:h-14 sm:p-2 lg:h-16 ${
                      hasItems
                        ? "border-accent/20 bg-panel shadow-subtle hover:border-accent/45"
                        : "border-line/80 bg-panel/60 text-muted"
                    } ${isToday ? "ring-2 ring-accent/25" : ""}`}
                    key={dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(dateKey)}
                  >
                    <span className={`block text-xs font-semibold ${hasItems ? "text-foreground" : "text-muted"}`}>
                      {date.getUTCDate()}
                    </span>
                    <span className="mt-1 flex max-h-5 flex-wrap gap-0.5 overflow-hidden sm:gap-1">
                      {dayItems.slice(0, 10).map((item) => (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full sm:h-2 sm:w-2"
                          key={item.id}
                          style={{ backgroundColor: colorFor(item) }}
                        />
                      ))}
                      {dayItems.length > 10 ? (
                        <span className="text-[9px] font-semibold text-muted">+{dayItems.length - 10}</span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-line bg-muted/20 p-6 text-center text-sm text-muted">
            Belum ada agenda Planner yang tersinkron ke OPS untuk 30 hari ke depan.
          </div>
        )}
      </div>

      {selectedDateKey ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-sidebar/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
          <div className="max-h-[88vh] w-full max-w-2xl overflow-hidden rounded-t-[24px] border border-line bg-panel shadow-xl sm:rounded-[24px]">
            <div className="flex items-start justify-between gap-3 border-b border-line bg-surface/60 p-4 sm:p-5">
              <div>
                <p className="text-lg font-bold text-foreground">
                  {selectedDate ? formatDate(selectedDate) : "Detail agenda"}
                </p>
                <p className="mt-1 text-sm text-muted">{selectedDayItems.length} agenda pada tanggal ini</p>
              </div>
              <button
                aria-label="Tutup detail agenda"
                className="button-press flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-panel text-foreground"
                type="button"
                onClick={() => setSelectedDateKey(null)}
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>
            <div className="max-h-[62vh] space-y-3 overflow-y-auto p-4 sm:p-5">
              {selectedDayItems.length ? (
                selectedDayItems.map((item) => (
                  <article className="rounded-[18px] border border-line bg-surface/60 p-4" key={item.id}>
                    <div className="flex gap-3">
                      <span
                        aria-hidden="true"
                        className="mt-1 h-12 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: colorFor(item) }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-base font-semibold text-foreground">{item.title}</p>
                        <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                          <Clock3 aria-hidden="true" className="shrink-0" size={15} />
                          {[item.startTime, item.endTime].filter(Boolean).join(" - ") || "Jam belum diisi"}
                        </p>
                        <p className="mt-1.5 flex items-center gap-2 text-sm text-muted">
                          <Building2 aria-hidden="true" className="shrink-0" size={15} />
                          {item.brand || "Brand belum diisi"}
                        </p>
                        {item.location ? (
                          <p className="mt-3 flex items-start gap-2 whitespace-pre-wrap break-words rounded-xl border border-line/80 bg-panel p-3 text-sm text-muted">
                            <MapPin aria-hidden="true" className="mt-0.5 shrink-0" size={15} />
                            {item.location}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </article>
                ))
              ) : (
                <div className="rounded-3xl border border-dashed border-line bg-muted/20 p-6 text-center text-sm text-muted">
                  Tidak ada agenda Planner pada tanggal ini.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
