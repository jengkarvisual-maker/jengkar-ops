import {
  Prisma,
  SalesMarketingManagerPaymentStatus,
  SalesMarketingManagerReportStatus,
} from "@prisma/client";

import {
  DEFAULT_SALES_MARKETING_MANAGER_ASSIGNMENTS,
  MANAGER_KPI_TARGETS,
  calculateDailyMarketingScore,
} from "@/lib/sales-marketing-kpi";
import { prisma } from "@/lib/prisma";
import { parseDateInput } from "@/lib/utils";

async function main() {
  if (process.env.OPS_SEED_SALES_MARKETING_MANAGER_KPI !== "1") {
    throw new Error("Set OPS_SEED_SALES_MARKETING_MANAGER_KPI=1 untuk menjalankan seed contoh lokal.");
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Seed contoh Sales & Marketing Manager tidak boleh dijalankan di production.");
  }

  const activationDate = parseDateInput(process.env.SALES_MARKETING_MANAGER_KPI_ACTIVATION_DATE ?? "2026-09-01");
  const owner = await prisma.user.findFirst({
    where: { role: "OWNER" },
    select: { id: true },
  });

  if (!owner) {
    throw new Error("Owner belum tersedia. Jalankan seed user dasar terlebih dahulu.");
  }

  for (const config of DEFAULT_SALES_MARKETING_MANAGER_ASSIGNMENTS) {
    const user = await prisma.user.findFirst({
      where: {
        role: "KARYAWAN",
        isActive: true,
        OR: [
          { email: { equals: config.email, mode: Prisma.QueryMode.insensitive } },
          ...config.aliases.map((alias) => ({ name: { contains: alias, mode: Prisma.QueryMode.insensitive } })),
        ],
      },
      select: { id: true, name: true },
    });

    if (!user) {
      console.log(`Lewati ${config.displayName}: user belum ada.`);
      continue;
    }

    const assignment = await prisma.salesMarketingManagerAssignment.upsert({
      where: {
        userId_brand: {
          brand: config.brand,
          userId: user.id,
        },
      },
      update: {
        activationDate,
        displayName: config.displayName,
        isActive: true,
      },
      create: {
        activationDate,
        brand: config.brand,
        createdByUserId: owner.id,
        displayName: config.displayName,
        userId: user.id,
      },
    });

    const sampleDates = ["2026-09-02", "2026-09-03", "2026-09-04"];
    for (const [index, dateString] of sampleDates.entries()) {
      const reportDate = parseDateInput(dateString);
      if (!reportDate) continue;

      const details = MANAGER_KPI_TARGETS.map((target, targetIndex) => ({
        category: target.category,
        targetCount: target.target,
        actualCount: index === 0
          ? target.target
          : index === 1
            ? target.target + (targetIndex % 2)
            : Math.max(target.target - 1, 0),
      }));
      const score = calculateDailyMarketingScore(details);
      const report = await prisma.salesMarketingManagerDailyReport.upsert({
        where: {
          assignmentId_reportDate: {
            assignmentId: assignment.id,
            reportDate,
          },
        },
        update: {
          achievedCount: score.achievedCount,
          assessedCategoryCount: score.categoryCount,
          scorePercent: score.scorePercent,
          status: SalesMarketingManagerReportStatus.COMPLETE,
        },
        create: {
          achievedCount: score.achievedCount,
          assessedCategoryCount: score.categoryCount,
          assignmentId: assignment.id,
          brand: assignment.brand,
          createdByUserId: owner.id,
          reportDate,
          scorePercent: score.scorePercent,
          status: SalesMarketingManagerReportStatus.COMPLETE,
          submittedAt: new Date(),
          userId: assignment.userId,
        },
      });

      for (const detail of details) {
        await prisma.salesMarketingManagerDailyDetail.upsert({
          where: {
            reportId_category: {
              category: detail.category,
              reportId: report.id,
            },
          },
          update: detail,
          create: {
            ...detail,
            reportId: report.id,
          },
        });
      }
    }

    await prisma.salesMarketingSalesDeal.create({
      data: {
        amountReceived: 500_000,
        assignmentId: assignment.id,
        brand: assignment.brand,
        clientName: `Contoh Client ${config.displayName}`,
        contractNumber: `DEV-${config.displayName.toUpperCase()}-001`,
        contractValue: 1_500_000,
        createdByUserId: owner.id,
        dealDate: parseDateInput("2026-09-05") ?? new Date(),
        isComplete: false,
        jobType: "Contoh pekerjaan kontrak",
        paymentStatus: SalesMarketingManagerPaymentStatus.SUDAH_DP,
        prospectSource: "Seed lokal",
        userId: assignment.userId,
      },
    });

    console.log(`Seed manager KPI: ${config.displayName} -> ${config.responsibility}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
