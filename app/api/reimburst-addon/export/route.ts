import { BillingSubmissionStatus, UserRole } from "@prisma/client";
import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import {
  ALL_BILLING_SUBMISSION_FILTER,
  getAddonWorkTypeLabel,
  getAddonWorkUnit,
  getBillingBrandLabel,
  getBillingTypeLabel,
  getTelegramDeliveryStatusLabel,
  isBillingBrandFilter,
  isBillingSubmissionTypeFilter,
} from "@/lib/billing-submissions";
import { getCurrentUserProfile } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatCurrency, formatDate, formatDateTime, parseDateInput } from "@/lib/utils";

export const runtime = "nodejs";

function readQueryParam(searchParams: URLSearchParams, key: string) {
  return searchParams.get(key)?.trim() ?? "";
}

function normalizeDateRange(startDate: string, endDate: string) {
  if (startDate && endDate && startDate > endDate) {
    return {
      startDate: endDate,
      endDate: startDate,
    };
  }

  return { startDate, endDate };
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
  page.drawText(text, { x, y, size, font, color });
}

function drawRule(page: import("pdf-lib").PDFPage, y: number) {
  page.drawLine({
    start: { x: 40, y },
    end: { x: 555, y },
    thickness: 1,
    color: rgb(0.88, 0.88, 0.9),
  });
}

function wrapText(
  text: string,
  maxWidth: number,
  font: import("pdf-lib").PDFFont,
  size: number,
) {
  const words = text.split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return [""];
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

  return lines;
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
  const lines = wrapText(text, maxWidth, font, size);

  lines.forEach((line, index) => {
    drawText(page, line, x, y - index * lineHeight, size, font, color);
  });

  return y - (lines.length - 1) * lineHeight;
}

function formatPrintDate(value = new Date()) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(value);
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

export async function GET(request: Request) {
  const user = await getCurrentUserProfile();

  if (!user) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  if (user.role !== UserRole.OWNER) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const billingTypeParam = readQueryParam(searchParams, "filterType");
  const brandParam = readQueryParam(searchParams, "filterBrand");
  const requestedUserId = readQueryParam(searchParams, "filterUserId");
  const requestedStatus = readQueryParam(searchParams, "filterStatus");
  const normalizedDateRange = normalizeDateRange(
    readQueryParam(searchParams, "filterStartDate"),
    readQueryParam(searchParams, "filterEndDate"),
  );
  const selectedBillingType = isBillingSubmissionTypeFilter(billingTypeParam)
    ? billingTypeParam
    : ALL_BILLING_SUBMISSION_FILTER;
  const selectedBrand = isBillingBrandFilter(brandParam)
    ? brandParam
    : ALL_BILLING_SUBMISSION_FILTER;
  const selectedStatus =
    requestedStatus === "UNPAID" ||
    requestedStatus === "PAID" ||
    requestedStatus === BillingSubmissionStatus.CANCELED
      ? requestedStatus
      : ALL_BILLING_SUBMISSION_FILTER;
  const startDate = parseDateInput(normalizedDateRange.startDate);
  const endDate = parseDateInput(normalizedDateRange.endDate);

  const selectedEmployee = requestedUserId
    ? await prisma.user.findFirst({
        where: {
          id: requestedUserId,
          role: UserRole.KARYAWAN,
        },
        select: {
          id: true,
          name: true,
        },
      })
    : null;

  if (requestedUserId && !selectedEmployee) {
    return NextResponse.json({ message: "Karyawan filter tidak ditemukan." }, { status: 404 });
  }

  const rows = await prisma.billingSubmission.findMany({
    where: {
      user: {
        role: UserRole.KARYAWAN,
      },
      ...(selectedStatus === "UNPAID"
        ? { isPaid: false, status: BillingSubmissionStatus.ACTIVE, hiddenFromOwner: false }
        : selectedStatus === "PAID"
          ? { isPaid: true, status: BillingSubmissionStatus.ACTIVE, hiddenFromOwner: false }
          : selectedStatus === BillingSubmissionStatus.CANCELED
            ? { status: BillingSubmissionStatus.CANCELED }
            : { hiddenFromOwner: false, status: BillingSubmissionStatus.ACTIVE }),
      ...(selectedEmployee ? { userId: selectedEmployee.id } : {}),
      ...(selectedBillingType !== ALL_BILLING_SUBMISSION_FILTER
        ? { billingType: selectedBillingType }
        : {}),
      ...(selectedBrand !== ALL_BILLING_SUBMISSION_FILTER ? { brand: selectedBrand } : {}),
      ...(startDate || endDate
        ? {
            transactionDate: {
              ...(startDate ? { gte: startDate } : {}),
              ...(endDate ? { lte: endDate } : {}),
            },
          }
        : {}),
    },
    include: {
      user: {
        select: {
          name: true,
        },
      },
    },
    orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }],
  });

  if (rows.length === 0) {
    return NextResponse.json(
      { message: "Belum ada data tagihan untuk filter yang dipilih." },
      { status: 404 },
    );
  }

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logoBytes = await loadLogo();
  let page: import("pdf-lib").PDFPage | null = null;
  let y = 0;

  const startNewPage = async () => {
    page = pdf.addPage([595.28, 841.89]);
    y = 790;

    if (logoBytes) {
      try {
        const image = await pdf.embedPng(logoBytes);
        const maxWidth = 72;
        const scale = maxWidth / image.width;
        const width = image.width * scale;
        const height = image.height * scale;

        page.drawImage(image, {
          x: 42,
          y: 748,
          width,
          height,
        });
      } catch {
        drawText(page, "Rumah Jengkar", 42, 790, 15, boldFont);
      }
    } else {
      drawText(page, "Rumah Jengkar", 42, 790, 15, boldFont);
    }

    drawText(page, "REKAP TAGIHAN REIMBURST & ADD ON", 235, 790, 15, boldFont);
    drawText(page, `Tanggal cetak: ${formatPrintDate()}`, 382, 772, 9, font, rgb(0.35, 0.35, 0.38));
    drawRule(page, 738);
  };

  await startNewPage();

  if (!page) {
    throw new Error("PDF page gagal diinisialisasi.");
  }

  const firstPage = page;

  drawText(firstPage, "Filter Aktif", 42, 716, 10.5, boldFont);
  drawText(
    firstPage,
    `Jenis Tagihan: ${
      selectedBillingType === ALL_BILLING_SUBMISSION_FILTER
        ? "Semua"
        : getBillingTypeLabel(selectedBillingType)
    }`,
    42,
    698,
    9.5,
    font,
  );
  drawText(
    firstPage,
    `Nama: ${selectedEmployee?.name ?? "Semua karyawan"}`,
    42,
    682,
    9.5,
    font,
  );
  drawText(
    firstPage,
    `Brand: ${
      selectedBrand === ALL_BILLING_SUBMISSION_FILTER ? "Semua brand" : getBillingBrandLabel(selectedBrand)
    }`,
    42,
    666,
    9.5,
    font,
  );
  drawText(
    firstPage,
    `Periode: ${
      normalizedDateRange.startDate || normalizedDateRange.endDate
        ? `${normalizedDateRange.startDate || "-"} s/d ${normalizedDateRange.endDate || "-"}`
        : "Semua tanggal"
    }`,
    42,
    650,
    9.5,
    font,
  );
  drawText(firstPage, `Total data: ${rows.length}`, 42, 634, 9.5, font);
  drawRule(firstPage, 610);
  y = 590;

  for (const row of rows) {
    const detailLines =
      row.billingType === "REIMBURSEMENT"
        ? [
            `Nominal: ${formatCurrency(row.reimbursementAmount ?? 0)}`,
          ]
        : row.addonWorkType
          ? [
              `Pekerjaan: ${getAddonWorkTypeLabel(row.addonWorkType)}`,
              `Jumlah: ${row.addonQuantity ?? 0} ${getAddonWorkUnit(row.addonWorkType)}`,
              `Harga satuan: ${formatCurrency(row.addonUnitRate ?? 0)}`,
              `Total: ${formatCurrency(row.addonTotal ?? 0)}`,
            ]
          : [];

    const descriptionLines = wrapText(row.description, 475, font, 9);
    const estimatedHeight = 96 + detailLines.length * 12 + Math.max(0, descriptionLines.length - 1) * 11;

    if (y - estimatedHeight < 110) {
      await startNewPage();
      y = 716;
    }

    if (!page) {
      throw new Error("PDF page tidak tersedia saat menulis item.");
    }

    const currentPage = page;

    drawText(currentPage, row.user.name, 42, y, 10.5, boldFont);
    drawText(currentPage, getBillingTypeLabel(row.billingType), 190, y, 10, boldFont);
    drawText(currentPage, formatDate(row.transactionDate), 330, y, 9, font, rgb(0.35, 0.35, 0.38));
    drawText(currentPage, getBillingBrandLabel(row.brand), 455, y, 9, font, rgb(0.35, 0.35, 0.38));

    let localY = y - 18;

    detailLines.forEach((line) => {
      drawText(currentPage, line, 52, localY, 9, font);
      localY -= 12;
    });

    localY = drawWrappedText(
      currentPage,
      `Keterangan: ${row.description}`,
      52,
      localY - 2,
      475,
      11,
      9,
      font,
    ) - 18;

    drawText(
      currentPage,
      `Dibuat ${formatDateTime(row.createdAt)} | Telegram ${getTelegramDeliveryStatusLabel(row.telegramStatus)}${
        row.telegramSentAt ? ` | Terkirim ${formatDateTime(row.telegramSentAt)}` : ""
      }${row.isPaid ? ` | Dibayar ${row.paidAt ? formatDateTime(row.paidAt) : "-"}` : ""}`,
      52,
      localY,
      8.5,
      font,
      rgb(0.35, 0.35, 0.38),
    );

    y = localY - 20;
    drawRule(currentPage, y + 8);
  }

  const fileNameParts = [
    "rekap-tagihan",
    normalizedDateRange.startDate || "all",
    normalizedDateRange.endDate || "all",
  ];

  const bytes = await pdf.save();

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileNameParts.join("-")}.pdf"`,
    },
  });
}
