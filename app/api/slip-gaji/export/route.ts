import { UserRole } from "@prisma/client";
import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { getCurrentUserProfile } from "@/lib/auth";
import { getOwnerSlipGajiData } from "@/lib/slip-gaji";
import { formatCurrency, formatDate, formatHours, formatScore } from "@/lib/utils";

export const runtime = "nodejs";

type ExportPayload = {
  userId?: string;
  monthKey?: string;
  baseSalary?: number | string | null;
  overtimeRate?: number | string | null;
  monthlyRevenue?: number | string | null;
};

function parseMoneyValue(value: number | string | null | undefined) {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  const normalized = String(value ?? "").replace(/[^\d]/g, "");

  if (!normalized) {
    return 0;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function formatPrintDate(value = new Date()) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(value);
}

function drawText(
  page: import("pdf-lib").PDFPage,
  text: string,
  x: number,
  y: number,
  size: number,
  font: import("pdf-lib").PDFFont,
  color = rgb(0.07, 0.07, 0.07),
) {
  page.drawText(text, {
    x,
    y,
    size,
    font,
    color,
  });
}

function drawWrappedText(
  page: import("pdf-lib").PDFPage,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  size: number,
  font: import("pdf-lib").PDFFont,
  color = rgb(0.35, 0.35, 0.38),
) {
  const words = text.split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return y;
  }

  const lines: string[] = [];
  let currentLine = "";

  words.forEach((word) => {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    const width = font.widthOfTextAtSize(candidate, size);

    if (width <= maxWidth || !currentLine) {
      currentLine = candidate;
      return;
    }

    lines.push(currentLine);
    currentLine = word;
  });

  if (currentLine) {
    lines.push(currentLine);
  }

  lines.forEach((line, index) => {
    drawText(page, line, x, y - index * lineHeight, size, font, color);
  });

  return y - (lines.length - 1) * lineHeight;
}

function drawRule(page: import("pdf-lib").PDFPage, y: number) {
  page.drawLine({
    start: { x: 40, y },
    end: { x: 555, y },
    thickness: 1,
    color: rgb(0.88, 0.88, 0.9),
  });
}

function drawSummaryRow(
  page: import("pdf-lib").PDFPage,
  label: string,
  value: string,
  y: number,
  font: import("pdf-lib").PDFFont,
  boldFont: import("pdf-lib").PDFFont,
  strong = false,
  leftX = 52,
  valueRightX = 543,
) {
  drawText(page, label, leftX, y, strong ? 10 : 9.5, strong ? boldFont : font);
  const rightWidth = (strong ? boldFont : font).widthOfTextAtSize(value, strong ? 10 : 9.5);
  drawText(page, value, valueRightX - rightWidth, y, strong ? 10 : 9.5, strong ? boldFont : font);
}

async function loadLogo() {
  const fileNames = ["rumah-jengkar-logo-cropped.png", "rumah-jengkar-logo.png"];

  for (const fileName of fileNames) {
    try {
      const filePath = path.join(process.cwd(), "public", fileName);
      return await fs.readFile(filePath);
    } catch {
      continue;
    }
  }

  return null;
}

export async function POST(request: Request) {
  const user = await getCurrentUserProfile();

  if (!user) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  if (user.role !== UserRole.OWNER) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const payload = (await request.json().catch(() => null)) as ExportPayload | null;
  const selectedUserId = payload?.userId?.trim() ?? "";
  const selectedMonthKey = payload?.monthKey?.trim() ?? "";

  if (!selectedUserId) {
    return NextResponse.json({ message: "Nama karyawan belum dipilih." }, { status: 400 });
  }

  if (!selectedMonthKey) {
    return NextResponse.json({ message: "Bulan belum dipilih." }, { status: 400 });
  }

  const slipData = await getOwnerSlipGajiData({
    userId: selectedUserId,
    monthKey: selectedMonthKey,
  });

  if (!slipData.selectedUserId || !slipData.selectedUserName) {
    return NextResponse.json({ message: "Karyawan tidak ditemukan." }, { status: 404 });
  }

  const baseSalary = parseMoneyValue(payload?.baseSalary);
  const overtimeRate = parseMoneyValue(payload?.overtimeRate);
  const monthlyRevenue = parseMoneyValue(payload?.monthlyRevenue);
  const revenueFee = Math.round(monthlyRevenue * 0.1);
  const totalOvertimePay = slipData.overtimeTotalHours * overtimeRate;
  const addonAmount = slipData.earningSummary?.addonAmount ?? 0;
  const reimbursementAmount = slipData.earningSummary?.reimbursementAmount ?? 0;
  const totalEarning = baseSalary + totalOvertimePay + slipData.bonusKpi + addonAmount + revenueFee;
  const salaryTransferEstimate = baseSalary + slipData.bonusKpi + revenueFee;

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logoBytes = await loadLogo();

  if (logoBytes) {
    try {
      const image = await pdf.embedPng(logoBytes);
      const maxWidth = 86;
      const scale = maxWidth / image.width;
      const width = image.width * scale;
      const height = image.height * scale;

      page.drawImage(image, {
        x: 42,
        y: 760,
        width,
        height,
      });
    } catch {
      drawText(page, "Rumah Jengkar", 42, 790, 15, boldFont);
    }
  } else {
    drawText(page, "Rumah Jengkar", 42, 790, 15, boldFont);
  }

  drawText(page, "SLIP GAJI", 418, 790, 18, boldFont);
  drawText(page, `Tanggal cetak: ${formatPrintDate()}`, 382, 772, 9, font, rgb(0.35, 0.35, 0.38));
  drawRule(page, 738);

  drawText(page, "Identitas", 42, 716, 10.5, boldFont);
  drawText(page, `Nama Karyawan: ${slipData.selectedUserName}`, 42, 698, 9.5, font);
  drawText(page, `Bulan: ${slipData.selectedMonthLabel}`, 320, 698, 9.5, font);

  drawText(page, "Breakdown Gaji", 42, 670, 10.5, boldFont);
  drawSummaryRow(page, "Gaji Pokok / Upah Harian", formatCurrency(baseSalary), 650, font, boldFont);
  drawSummaryRow(page, "Total Uang Lembur", formatCurrency(totalOvertimePay), 634, font, boldFont);
  drawSummaryRow(page, "Bonus KPI", formatCurrency(slipData.bonusKpi), 618, font, boldFont);
  drawSummaryRow(page, "Total Pekerjaan Add On", formatCurrency(addonAmount), 602, font, boldFont);
  drawSummaryRow(page, "Fee Omzet 10%", formatCurrency(revenueFee), 586, font, boldFont);
  drawSummaryRow(page, "Total Penghasilan Bulanan", formatCurrency(totalEarning), 568, font, boldFont, true);
  drawSummaryRow(page, "Total Reimbursement", formatCurrency(reimbursementAmount), 550, font, boldFont);
  drawSummaryRow(page, "Estimasi Transfer Gaji", formatCurrency(salaryTransferEstimate), 532, font, boldFont, true);
  drawRule(page, 514);

  drawText(page, "Detail Lembur", 42, 492, 10.5, boldFont);
  drawSummaryRow(page, "Total jam lembur", formatHours(slipData.overtimeTotalHours), 474, font, boldFont, false, 52, 275);
  drawSummaryRow(page, "Harga lembur per jam", formatCurrency(overtimeRate), 458, font, boldFont, false, 52, 275);
  drawSummaryRow(page, "Total uang lembur", formatCurrency(totalOvertimePay), 442, font, boldFont, false, 52, 275);

  drawRule(page, 410);

  drawText(page, "Fee Omzet", 310, 492, 10.5, boldFont);
  drawSummaryRow(page, "Omzet manual", formatCurrency(monthlyRevenue), 474, font, boldFont, false, 310, 545);
  drawSummaryRow(page, "Fee 10%", formatCurrency(revenueFee), 458, font, boldFont, false, 310, 545);

  drawText(page, "Bonus KPI", 42, 388, 10.5, boldFont);
  drawSummaryRow(page, "Nilai bonus", formatCurrency(slipData.bonusKpi), 370, font, boldFont, false, 52, 275);
  drawWrappedText(
    page,
    slipData.bonusKpiMessage ?? "Bonus KPI mengikuti logic simulasi uang karyawan untuk bulan terpilih.",
    42,
    354,
    180,
    11,
    8.8,
    font,
    rgb(0.35, 0.35, 0.38),
  );

  drawText(page, "Rekap Absensi", 310, 388, 10.5, boldFont);
  drawSummaryRow(page, "Check in tepat waktu", `${slipData.attendanceRecap.onTime} kali`, 370, font, boldFont, false, 310, 545);
  drawSummaryRow(page, "Check in terlambat", `${slipData.attendanceRecap.late} kali`, 354, font, boldFont, false, 310, 545);
  drawSummaryRow(
    page,
    "Check out di atas jam 17.00",
    `${slipData.attendanceRecap.checkoutAfterFive} kali`,
    338,
    font,
    boldFont,
    false,
    310,
    545,
  );

  drawRule(page, 318);

  drawText(page, "KPI", 42, 296, 10.5, boldFont);
  drawSummaryRow(
    page,
    `Nilai KPI ${slipData.selectedMonthLabel}`,
    slipData.monthlyKpi ? formatScore(slipData.monthlyKpi.totalScore) : "Belum tersedia",
    278,
    font,
    boldFont,
  );
  drawSummaryRow(
    page,
    "Nilai rata-rata KPI karyawan",
    slipData.averageKpi !== null ? formatScore(slipData.averageKpi) : "Belum tersedia",
    262,
    font,
    boldFont,
  );

  drawRule(page, 230);

  drawText(page, "Irawan Gepy Kristianto", 336, 178, 10, boldFont);
  drawText(page, "Owner", 336, 162, 9, font, rgb(0.35, 0.35, 0.38));
  page.drawLine({
    start: { x: 336, y: 205 },
    end: { x: 522, y: 205 },
    thickness: 1,
    color: rgb(0.7, 0.7, 0.72),
  });

  drawText(page, "Rumah Jengkar", 42, 104, 8.5, boldFont, rgb(0.35, 0.35, 0.38));
  drawText(page, `Data dibaca dari sistem OPS pada ${formatDate(new Date())}`, 42, 90, 8.5, font, rgb(0.5, 0.5, 0.54));
  drawText(
    page,
    "Catatan: Uang Lembur, Pekerjaan Add On, dan Reimbursement sudah diterima per minggu.",
    42,
    66,
    8,
    font,
    rgb(0.45, 0.45, 0.48),
  );

  const bytes = await pdf.save();
  const fileName = `slip-gaji-${slipData.selectedUserName.replace(/\s+/g, "-").toLowerCase()}-${selectedMonthKey}.pdf`;

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
