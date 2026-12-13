import { readFile } from "node:fs/promises";
import path from "node:path";

import fontkit from "@pdf-lib/fontkit";
import { PaymentReceiptItemType, UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { getCurrentUserProfile } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatCurrency, formatDate, formatDateTime, formatTime } from "@/lib/utils";

type RouteContext = {
  params: Promise<{
    receiptId: string;
  }>;
};

function formatDuration(minutes?: number | null) {
  const safeMinutes = Math.max(0, Math.round(minutes ?? 0));
  const hours = Math.floor(safeMinutes / 60);
  const rest = safeMinutes % 60;

  if (hours <= 0) return `${rest} menit`;
  if (rest <= 0) return `${hours} jam`;
  return `${hours} jam ${rest} menit`;
}

function safeFilename(value: string) {
  return value
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function GET(_request: Request, context: RouteContext) {
  const user = await getCurrentUserProfile();

  if (!user) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { receiptId } = await context.params;
  const receipt = await prisma.paymentReceipt.findUnique({
    where: {
      id: receiptId,
    },
    include: {
      employee: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      confirmedBy: {
        select: {
          name: true,
        },
      },
      items: {
        orderBy: [{ itemDate: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  if (!receipt) {
    return NextResponse.json({ message: "Tanda terima tidak ditemukan." }, { status: 404 });
  }

  if (user.role !== UserRole.OWNER && user.role !== UserRole.ADMIN && receipt.employeeId !== user.id) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);

  const poppinsRegularPath = path.join(
    process.cwd(),
    "public",
    "receipt-assets",
    "Poppins-Regular.ttf",
  );
  const poppinsSemiboldPath = path.join(
    process.cwd(),
    "public",
    "receipt-assets",
    "Poppins-SemiBold.ttf",
  );
  let regularFont = await pdf.embedFont(StandardFonts.Helvetica);
  let boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);

  try {
    const [regularBytes, semiboldBytes] = await Promise.all([
      readFile(poppinsRegularPath),
      readFile(poppinsSemiboldPath),
    ]);
    regularFont = await pdf.embedFont(regularBytes);
    boldFont = await pdf.embedFont(semiboldBytes);
  } catch {
    regularFont = await pdf.embedFont(StandardFonts.Helvetica);
    boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  }

  const logoPath = path.join(process.cwd(), "public", "receipt-assets", "rumah-jengkar-logo.png");
  let logoImage = null;

  try {
    logoImage = await pdf.embedPng(await readFile(logoPath));
  } catch {
    logoImage = null;
  }

  const pageSize: [number, number] = [595.28, 841.89];
  const margin = 40;
  const contentWidth = pageSize[0] - margin * 2;
  let page = pdf.addPage(pageSize);
  let y = 790;
  let pageNumber = 1;

  function cleanText(text: string) {
    return String(text || "-").replace(/\s+/g, " ").trim();
  }

  function activeFont(bold = false) {
    return bold ? boldFont : regularFont;
  }

  function drawText(text: string, x: number, yy: number, size = 9.5, bold = false, color = rgb(0.12, 0.12, 0.12)) {
    page.drawText(cleanText(text), {
      x,
      y: yy,
      size,
      font: activeFont(bold),
      color,
    });
  }

  function drawRightText(text: string, rightX: number, yy: number, size = 9, bold = false) {
    const value = cleanText(text);
    const width = activeFont(bold).widthOfTextAtSize(value, size);
    drawText(value, rightX - width, yy, size, bold);
  }

  function wrapText(text: string, maxWidth: number, size = 8, bold = false) {
    const font = activeFont(bold);
    const normalized = cleanText(text);
    const words = normalized.split(" ");
    const lines: string[] = [];
    let currentLine = "";

    words.forEach((word) => {
      const candidate = currentLine ? `${currentLine} ${word}` : word;

      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        currentLine = candidate;
        return;
      }

      if (currentLine) {
        lines.push(currentLine);
        currentLine = "";
      }

      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        currentLine = word;
        return;
      }

      let chunk = "";
      Array.from(word).forEach((char) => {
        const candidateChunk = `${chunk}${char}`;
        if (font.widthOfTextAtSize(candidateChunk, size) <= maxWidth) {
          chunk = candidateChunk;
        } else {
          if (chunk) lines.push(chunk);
          chunk = char;
        }
      });
      currentLine = chunk;
    });

    if (currentLine) {
      lines.push(currentLine);
    }

    return lines.length > 0 ? lines : ["-"];
  }

  function drawFooter() {
    drawText(`Halaman ${pageNumber}`, pageSize[0] - margin - 48, 28, 7.5);
  }

  function addPageIfNeeded(minY = 90) {
    if (y >= minY) return;
    drawFooter();
    page = pdf.addPage(pageSize);
    pageNumber += 1;
    y = 790;
  }

  if (logoImage) {
    const logoWidth = 86;
    const logoHeight = (logoImage.height / logoImage.width) * logoWidth;
    page.drawImage(logoImage, { x: margin, y: 746, width: logoWidth, height: logoHeight });
  }

  drawText("TANDA TERIMA PEMBAYARAN", 166, 784, 16, true);
  drawText("REIMBURST, ADD ON & LEMBUR", 166, 764, 11.5, true);
  drawText(`Nomor: ${receipt.receiptNumber}`, 166, 739, 8.8);
  y = 710;

  const identityRows = [
    ["Nama karyawan", receipt.employee.name],
    ["Email", receipt.employee.email],
    ["Periode pembayaran", `${formatDate(receipt.periodStart)} - ${formatDate(receipt.periodEnd)}`],
    ["Tanggal transfer", formatDate(receipt.transferDate)],
    ["Metode pembayaran", receipt.paymentMethod],
    ["Nomor referensi", receipt.referenceNumber ?? "-"],
    ["Status", receipt.status === "PAID" ? "Sudah Dibayar" : "Void/Dibatalkan"],
  ];

  identityRows.forEach(([label, value]) => {
    drawText(label, margin, y, 8.7, true);
    drawText(value, 174, y, 8.7);
    y -= 18;
  });

  function drawSection(title: string) {
    y -= 11;
    addPageIfNeeded();
    page.drawRectangle({
      x: margin,
      y: y - 7,
      width: contentWidth,
      height: 24,
      color: rgb(0.94, 0.94, 0.94),
    });
    drawText(title, margin + 9, y, 10.2, true);
    y -= 26;
  }

  function drawSimpleRows(
    headers: string[],
    rows: string[][],
    subtotalLabel: string,
    subtotal: string,
    widths: number[],
  ) {
    addPageIfNeeded();
    let x = margin;
    headers.forEach((header, index) => {
      if (index === headers.length - 1) {
        drawRightText(header, margin + contentWidth, y, 7.8, true);
      } else {
        drawText(header, x, y, 7.8, true);
      }
      x += widths[index] ?? 90;
    });
    y -= 15;

    if (rows.length === 0) {
      drawText("Tidak ada transaksi pada periode ini.", margin, y, 8.4);
      y -= 22;
    } else {
      rows.forEach((row) => {
        const wrappedCells = row.map((cell, index) =>
          wrapText(cell, Math.max(20, (widths[index] ?? 90) - (index === row.length - 1 ? 0 : 8)), 7.8),
        );
        const maxLines = Math.max(...wrappedCells.map((lines) => lines.length));
        const rowHeight = Math.max(24, maxLines * 11.5 + 8);
        addPageIfNeeded(rowHeight + 86);
        x = margin;
        wrappedCells.forEach((lines, index) => {
          if (index === row.length - 1) {
            lines.forEach((line, lineIndex) => {
              drawRightText(line, margin + contentWidth, y - lineIndex * 11.5, 7.8);
            });
          } else {
            lines.forEach((line, lineIndex) => {
              drawText(line, x, y - lineIndex * 11.5, 7.8);
            });
          }
          x += widths[index] ?? 90;
        });
        y -= rowHeight;
      });
    }

    y -= 2;
    drawRightText(subtotalLabel, margin + contentWidth - 92, y, 8.5, true);
    drawRightText(subtotal, margin + contentWidth, y, 8.5, true);
    y -= 18;
  }

  function drawSummaryRow(label: string, value: string, options?: { highlight?: boolean }) {
    const labelX = options?.highlight ? margin + 10 : margin;
    const valueX = 304;
    const labelWidth = valueX - labelX - 18;
    const valueWidth = margin + contentWidth - valueX - 10;
    const labelSize = options?.highlight ? 11 : 9;
    const valueSize = options?.highlight ? 14 : 9;
    const labelLines = wrapText(label, labelWidth, labelSize, true);
    const valueLines = wrapText(value, valueWidth, valueSize, true);
    const lineHeight = options?.highlight ? 14 : 12;
    const contentHeight = Math.max(labelLines.length, valueLines.length) * lineHeight;
    const rowHeight = Math.max(options?.highlight ? 38 : 19, contentHeight + (options?.highlight ? 16 : 7));

    addPageIfNeeded(rowHeight + 58);

    const highlightY = y - rowHeight + 11;

    if (options?.highlight) {
      page.drawRectangle({
        x: margin,
        y: highlightY,
        width: contentWidth,
        height: rowHeight,
        color: rgb(0.94, 0.97, 0.94),
      });
    }

    const getTextStartY = (lineCount: number, fontSize: number) => {
      if (!options?.highlight) return y;

      const blockHeight = (lineCount - 1) * lineHeight + fontSize;
      const blockBottomY = highlightY + (rowHeight - blockHeight) / 2;
      return blockBottomY + (lineCount - 1) * lineHeight;
    };

    const labelStartY = getTextStartY(labelLines.length, labelSize);
    const valueStartY = getTextStartY(valueLines.length, valueSize);

    labelLines.forEach((line, index) => {
      drawText(line, labelX, labelStartY - index * lineHeight, labelSize, true);
    });
    valueLines.forEach((line, index) => {
      drawText(line, valueX, valueStartY - index * lineHeight, valueSize, true);
    });

    y -= rowHeight;
  }

  const reimbursementItems = receipt.items.filter((item) => item.itemType === PaymentReceiptItemType.REIMBURSEMENT);
  const addonItems = receipt.items.filter((item) => item.itemType === PaymentReceiptItemType.ADD_ON);
  const overtimeItems = receipt.items.filter((item) => item.itemType === PaymentReceiptItemType.OVERTIME);

  drawSection("Detail Reimburst");
  drawSimpleRows(
    ["Tanggal", "Brand", "Keperluan", "Keterangan", "Nominal"],
    reimbursementItems.map((item) => [
      formatDate(item.itemDate),
      item.brand ?? "-",
      item.title,
      item.description ?? "-",
      formatCurrency(item.amount),
    ]),
    "Subtotal",
    formatCurrency(receipt.reimbursementSubtotal),
    [70, 100, 116, 154, 75],
  );

  drawSection("Detail Add On");
  drawSimpleRows(
    ["Tanggal", "Pekerjaan", "Brand/Project", "Keterangan", "Nominal"],
    addonItems.map((item) => [
      formatDate(item.itemDate),
      item.title,
      item.brand ?? "-",
      item.description ?? "-",
      formatCurrency(item.amount),
    ]),
    "Subtotal",
    formatCurrency(receipt.addonSubtotal),
    [70, 112, 118, 140, 75],
  );

  drawSection("Detail Lembur");
  drawSimpleRows(
    ["Tanggal", "Brand", "Jam", "Keterangan", "Nominal"],
    overtimeItems.map((item) => {
      const snapshot = item.snapshot as { checkIn?: string | null; checkOut?: string | null };
      return [
        formatDate(item.itemDate),
        item.brand ?? "Brand belum diisi",
        `${formatTime(snapshot.checkIn ?? null)} - ${formatTime(snapshot.checkOut ?? null)}`,
        `${formatDuration(item.overtimeMinutes)}${item.description ? ` - ${item.description}` : ""}`,
        formatCurrency(item.amount),
      ];
    }),
    `Total ${formatDuration(receipt.overtimeApprovedMinutes)}`,
    formatCurrency(receipt.overtimeSubtotal),
    [70, 112, 92, 166, 75],
  );

  drawSection("Ringkasan Akhir");
  const summaryRows = [
    ["Total Reimburst", formatCurrency(receipt.reimbursementSubtotal)],
    ["Total Add On", formatCurrency(receipt.addonSubtotal)],
    [`Total Lembur (${formatDuration(receipt.overtimeApprovedMinutes)} x ${formatCurrency(receipt.overtimeHourlyRate)}/jam)`, formatCurrency(receipt.overtimeSubtotal)],
    ["Dikonfirmasi oleh", receipt.confirmedBy.name],
    ["Dokumen dibuat", formatDateTime(receipt.confirmedAt)],
  ];

  summaryRows.slice(0, 3).forEach(([label, value]) => {
    drawSummaryRow(label, value);
  });

  y -= 8;
  drawSummaryRow("Total keseluruhan ditransfer", formatCurrency(receipt.totalTransfer), { highlight: true });
  y -= 8;

  summaryRows.slice(3).forEach(([label, value]) => {
    drawSummaryRow(label, value);
  });

  drawFooter();
  const bytes = await pdf.save();
  const filename = `Tanda-Terima_${safeFilename(receipt.employee.name)}_${safeFilename(formatDate(receipt.periodStart))}-${safeFilename(formatDate(receipt.periodEnd))}.pdf`;

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
