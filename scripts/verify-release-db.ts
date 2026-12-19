import { PrismaClient } from "@prisma/client";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

if (!process.env.DATABASE_URL && existsSync(".env.local")) {
  loadEnvFile(".env.local");
}

const prisma = new PrismaClient();

async function main() {
  const coreCounts = {
    user: await prisma.user.count(),
    attendance: await prisma.attendance.count(),
    dailyProgress: await prisma.dailyProgress.count(),
    employeeAddon: await prisma.employeeAddon.count(),
    billingSubmission: await prisma.billingSubmission.count(),
    paymentReceipt: await prisma.paymentReceipt.count(),
    kpiMonthly: await prisma.kpiMonthly.count(),
  };

  if (process.argv.includes("--core-only")) {
    console.log(JSON.stringify(coreCounts));
    return;
  }

  console.log(
    JSON.stringify({
      ...coreCounts,
      salesBrand: await prisma.salesPortalBrand.count(),
      salesEvidence: await prisma.salesPortalEvidence.count(),
    }),
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Database verification failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
