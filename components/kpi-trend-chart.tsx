"use client";

import { useMemo, useState } from "react";

import { formatScore } from "@/lib/utils";
import type { DashboardMonthOption, KpiTrendSeriesItem } from "@/types/dashboard";

type KpiTrendChartProps = {
  months: DashboardMonthOption[];
  series: KpiTrendSeriesItem[];
};

const PALETTE = [
  "#111111",
  "#166534",
  "#2563eb",
  "#b45309",
  "#7c3aed",
  "#dc2626",
  "#0f766e",
  "#be185d",
  "#374151",
  "#9333ea",
];

const CHART_WIDTH = 760;
const CHART_HEIGHT = 320;
const CHART_TOP = 28;
const CHART_RIGHT = 28;
const CHART_BOTTOM = 54;
const CHART_LEFT = 48;
const GRID_STEPS = [0, 25, 50, 75, 100];

function buildSeriesPath(series: KpiTrendSeriesItem, monthsCount: number) {
  const usableWidth = CHART_WIDTH - CHART_LEFT - CHART_RIGHT;
  const usableHeight = CHART_HEIGHT - CHART_TOP - CHART_BOTTOM;

  return series.points.reduce((parts, point, index) => {
    if (point.totalScore === null) {
      return parts;
    }

    const x =
      monthsCount <= 1
        ? CHART_LEFT + usableWidth / 2
        : CHART_LEFT + (usableWidth / Math.max(monthsCount - 1, 1)) * index;
    const y = CHART_TOP + ((100 - point.totalScore) / 100) * usableHeight;
    const prefix = parts.length === 0 || series.points[index - 1]?.totalScore === null ? "M" : "L";

    parts.push(`${prefix}${x.toFixed(2)},${y.toFixed(2)}`);
    return parts;
  }, [] as string[]);
}

function pointPosition(score: number | null, index: number, monthsCount: number) {
  if (score === null) {
    return null;
  }

  const usableWidth = CHART_WIDTH - CHART_LEFT - CHART_RIGHT;
  const usableHeight = CHART_HEIGHT - CHART_TOP - CHART_BOTTOM;
  const x =
    monthsCount <= 1
      ? CHART_LEFT + usableWidth / 2
      : CHART_LEFT + (usableWidth / Math.max(monthsCount - 1, 1)) * index;
  const y = CHART_TOP + ((100 - score) / 100) * usableHeight;

  return { x, y };
}

export function KpiTrendChart({ months, series }: KpiTrendChartProps) {
  const [selectedUserId, setSelectedUserId] = useState("all");

  const filteredSeries = useMemo(() => {
    if (selectedUserId === "all") {
      return series;
    }

    return series.filter((item) => item.userId === selectedUserId);
  }, [selectedUserId, series]);

  const chartLegend = filteredSeries.map((item, index) => ({
    ...item,
    color: PALETTE[index % PALETTE.length],
  }));

  if (months.length === 0 || series.length === 0) {
    return (
      <div className="ui-surface border-dashed px-5 py-8 text-center">
        <p className="text-lg font-semibold text-foreground">Belum ada histori KPI</p>
        <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-muted">
          Setelah data KPI bulanan mulai tersimpan pada beberapa bulan, grafik pergerakan KPI tim akan muncul di sini.
        </p>
      </div>
    );
  }

  const visibleSeries = chartLegend.slice(0, selectedUserId === "all" ? chartLegend.length : 1);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-[20px] border border-line bg-surface px-4 py-4 md:grid-cols-[minmax(0,1fr)_320px] md:items-end">
        <div className="text-sm leading-7 text-muted">
          Grafik ini menampilkan tren <strong className="text-foreground">total KPI</strong> dari bulan ke bulan. Default-nya seluruh tim, lalu bisa difokuskan ke satu karyawan bila ingin membaca pergerakan individu lebih jelas.
        </div>
        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Filter karyawan</span>
          <select
            className="ui-select"
            onChange={(event) => setSelectedUserId(event.target.value)}
            value={selectedUserId}
          >
            <option value="all">Semua karyawan</option>
            {series.map((item) => (
              <option key={item.userId} value={item.userId}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="ui-surface overflow-hidden p-4 md:p-5">
        <div className="overflow-x-auto">
          <svg
            aria-label="Grafik progres KPI tim"
            className="min-w-[720px]"
            role="img"
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          >
            {GRID_STEPS.map((step) => {
              const usableHeight = CHART_HEIGHT - CHART_TOP - CHART_BOTTOM;
              const y = CHART_TOP + ((100 - step) / 100) * usableHeight;

              return (
                <g key={step}>
                  <line
                    stroke="rgba(113, 113, 122, 0.18)"
                    strokeDasharray={step === 0 ? undefined : "4 4"}
                    x1={CHART_LEFT}
                    x2={CHART_WIDTH - CHART_RIGHT}
                    y1={y}
                    y2={y}
                  />
                  <text
                    fill="#71717a"
                    fontSize="12"
                    textAnchor="end"
                    x={CHART_LEFT - 10}
                    y={y + 4}
                  >
                    {step}
                  </text>
                </g>
              );
            })}

            {months.map((month, index) => {
              const usableWidth = CHART_WIDTH - CHART_LEFT - CHART_RIGHT;
              const x =
                months.length <= 1
                  ? CHART_LEFT + usableWidth / 2
                  : CHART_LEFT + (usableWidth / Math.max(months.length - 1, 1)) * index;

              return (
                <text
                  fill="#71717a"
                  fontSize="12"
                  key={month.key}
                  textAnchor="middle"
                  x={x}
                  y={CHART_HEIGHT - 18}
                >
                  {month.label}
                </text>
              );
            })}

            {visibleSeries.map((item) => {
              const path = buildSeriesPath(item, months.length);

              return (
                <g key={item.userId}>
                  <path
                    d={path.join(" ")}
                    fill="none"
                    stroke={item.color}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="3"
                  />

                  {item.points.map((point, index) => {
                    const position = pointPosition(point.totalScore, index, months.length);

                    if (!position) {
                      return null;
                    }

                    return (
                      <g key={`${item.userId}:${point.monthKey}`}>
                        <circle
                          cx={position.x}
                          cy={position.y}
                          fill={item.color}
                          r="4.5"
                        />
                        <title>{`${item.name} • ${point.label}: ${formatScore(point.totalScore)}`}</title>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visibleSeries.map((item) => (
            <div className="rounded-[18px] border border-line bg-white px-4 py-3" key={item.userId}>
              <div className="flex items-center gap-3">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <p className="font-semibold text-foreground">{item.name}</p>
              </div>
              <p className="mt-2 text-sm text-muted">
                KPI terbaru:{" "}
                <span className="font-semibold text-foreground">
                  {item.latestScore !== null ? formatScore(item.latestScore) : "-"}
                </span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
