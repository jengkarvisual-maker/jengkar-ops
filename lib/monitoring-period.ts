import { addDays, formatDate, formatDateInput, parseDateInput, startOfDay } from "@/lib/utils";

export type MonitoringPeriodPreset = "this-week" | "last-week" | "this-month" | "custom";

export type MonitoringPeriodSelection = {
  preset: MonitoringPeriodPreset;
  startDate: Date;
  endDate: Date;
  startDateInput: string;
  endDateInput: string;
  label: string;
  isValid: boolean;
  errorMessage: string | null;
};

function startOfAppWeek(anchor = new Date()) {
  const start = startOfDay(anchor);
  const day = start.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;

  return addDays(start, -daysSinceMonday);
}

function startOfAppMonth(anchor = new Date()) {
  const current = startOfDay(anchor);
  return parseDateInput(formatDateInput(current).slice(0, 8) + "01") ?? current;
}

export function getMonitoringPresetBounds(
  preset: MonitoringPeriodPreset,
  anchor = new Date(),
) {
  const thisWeekStart = startOfAppWeek(anchor);

  if (preset === "last-week") {
    const startDate = addDays(thisWeekStart, -7);
    return {
      startDate,
      endDate: addDays(startDate, 6),
    };
  }

  if (preset === "this-month") {
    const startDate = startOfAppMonth(anchor);
    return {
      startDate,
      endDate: startOfDay(anchor),
    };
  }

  return {
    startDate: thisWeekStart,
    endDate: addDays(thisWeekStart, 6),
  };
}

export function resolveMonitoringPeriod(input?: {
  preset?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  anchor?: Date;
}): MonitoringPeriodSelection {
  const preset: MonitoringPeriodPreset =
    input?.preset === "last-week" ||
    input?.preset === "this-month" ||
    input?.preset === "custom"
      ? input.preset
      : "this-week";
  const fallback = getMonitoringPresetBounds(preset, input?.anchor);
  const startDate = parseDateInput(input?.startDate) ?? fallback.startDate;
  const endDate = parseDateInput(input?.endDate) ?? fallback.endDate;
  const isValid = endDate.getTime() >= startDate.getTime();

  return {
    preset,
    startDate,
    endDate,
    startDateInput: formatDateInput(startDate),
    endDateInput: formatDateInput(endDate),
    label: formatMonitoringPeriodLabel(startDate, endDate),
    isValid,
    errorMessage: isValid ? null : "Tanggal akhir tidak boleh lebih kecil daripada tanggal awal.",
  };
}

export function getInclusiveDateRange(input: { startDate: Date; endDate: Date }) {
  return {
    start: input.startDate,
    endExclusive: addDays(input.endDate, 1),
  };
}

export function formatMonitoringPeriodLabel(startDate: Date, endDate: Date) {
  if (formatDateInput(startDate) === formatDateInput(endDate)) {
    return formatDate(startDate);
  }

  return `${formatDate(startDate)} - ${formatDate(endDate)}`;
}
