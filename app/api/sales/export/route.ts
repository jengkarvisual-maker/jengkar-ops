import { NextRequest, NextResponse } from "next/server";

import { getMonthRange, requireSalesMembership, SALES_STAGE_LABELS } from "@/lib/sales-portal";
import { prisma } from "@/lib/prisma";

function csvCell(value: unknown) {
  const text = String(value ?? "");
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  await requireSalesMembership();
  const range = getMonthRange(request.nextUrl.searchParams.get("month") ?? undefined);
  const opportunities = await prisma.salesPortalOpportunity.findMany({
    where: { deletedAt: null, createdAt: { gte: range.start, lt: range.end } },
    include: { customer: true, brand: true, currentPic: { select: { username: true } }, primaryCampaign: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
  const rows = [
    ["Tanggal lead", "Calon klien", "Brand", "Layanan", "Sumber", "Campaign utama", "PIC", "Tahap", "Estimasi", "Nilai closing"],
    ...opportunities.map((item) => [item.createdAt.toISOString(), item.customer.name, item.brand.name, item.serviceName, item.firstSource, item.primaryCampaign?.name ?? "-", item.currentPic.username ?? "-", SALES_STAGE_LABELS[item.stage], item.estimatedValue, item.finalValue ?? 0]),
  ];
  const body = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  return new NextResponse(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="sales-${range.monthKey}.csv"`, "Cache-Control": "private, no-store" } });
}
