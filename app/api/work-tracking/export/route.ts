import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";

import { getCurrentUserProfile } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { prisma } from "@/lib/prisma";
import { overtimeStatusLabel } from "@/lib/attendance-v2";
import { resolveMonitoringPeriod } from "@/lib/monitoring-period";
import { getMonthlyOvertimeSummary, getPeriodOvertimeSummary } from "@/lib/work-tracking";
import { formatDateInput, formatDateTime, formatMonthYear, formatTime } from "@/lib/utils";

function parseMonthKey(monthKey: string | null) {
  if (!monthKey) {
    return null;
  }

  const matched = monthKey.trim().match(/^(\d{4})-(\d{1,2})$/);

  if (!matched) {
    return null;
  }

  const year = Number(matched[1]);
  const month = Number(matched[2]);

  if (Number.isNaN(year) || Number.isNaN(month) || month < 1 || month > 12) {
    return null;
  }

  return { year, month };
}

function csvResponse(filename: string, csv: string) {
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

export async function GET(request: Request) {
  const user = await getCurrentUserProfile();

  if (!user) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  if (user.role !== UserRole.OWNER) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const monthKey = parseMonthKey(searchParams.get("monthKey"));
  const period = resolveMonitoringPeriod({
    preset: "custom",
    startDate: searchParams.get("startDate"),
    endDate: searchParams.get("endDate"),
  });
  const userId = searchParams.get("userId")?.trim() || undefined;

  if (!monthKey && (!period.startDateInput || !period.endDateInput || !period.isValid)) {
    return NextResponse.json({ message: period.errorMessage ?? "Periode tanggal belum valid." }, { status: 400 });
  }

  if (userId) {
    const employee = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        role: true,
      },
    });

    if (!employee || employee.role !== UserRole.KARYAWAN) {
      return NextResponse.json({ message: "Karyawan filter tidak ditemukan." }, { status: 404 });
    }
  }

  const overtimeSummary = monthKey
    ? await getMonthlyOvertimeSummary({
        year: monthKey.year,
        month: monthKey.month,
        userId,
      })
    : await getPeriodOvertimeSummary({
        startDate: period.startDate,
        endDate: period.endDate,
        userId,
      });

  if (overtimeSummary.rows.length === 0) {
    return NextResponse.json(
      { message: "Belum ada potensi atau approval lembur untuk filter yang dipilih." },
      { status: 404 },
    );
  }

  const rows: Array<Record<string, string | number>> = [];
  const periodLabel = monthKey ? formatMonthYear(monthKey.month, monthKey.year) : period.label;

  overtimeSummary.rows.forEach((row) => {
    rows.push({
      nama: row.name,
      tanggal: formatDateInput(row.date),
      periode: periodLabel,
      jamCheckIn: formatTime(row.checkIn),
      jamCheckOut: formatTime(row.checkOut),
      jumlahJamLemburPerHari: row.overtimeHours,
      totalJamLemburPerPeriode: row.monthTotalHours,
      statusApproval: overtimeStatusLabel(row.overtimeStatus),
      potentialOvertime: row.potentialOvertimeHours,
      approvedOvertime: row.overtimeHours,
      approvedBy: row.overtimeReviewerName ?? "",
      approvedAt: row.overtimeReviewedAt ? formatDateTime(row.overtimeReviewedAt) : "",
    });
  });

  const filenameUserSuffix = userId ? `-${userId}` : "-all";
  const filenamePeriod = monthKey
    ? `${monthKey.year}-${`${monthKey.month}`.padStart(2, "0")}`
    : `${period.startDateInput}-to-${period.endDateInput}`;

  return csvResponse(
    `ops-work-tracking-${filenamePeriod}${filenameUserSuffix}.csv`,
    toCsv(rows),
  );
}
