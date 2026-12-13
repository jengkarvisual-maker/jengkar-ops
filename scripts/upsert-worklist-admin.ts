import { UserRole } from "@prisma/client";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

import { hashPassword } from "@/lib/passwords";
import { prisma } from "@/lib/prisma";

if (existsSync(".env.local")) {
  loadEnvFile(".env.local");
}

if (existsSync(".env")) {
  loadEnvFile(".env");
}

const WORKLIST_ADMIN_EMAIL = "admin2@rumahjengkar.com";
const WORKLIST_ADMIN_PASSWORD = "admin5585";

async function main() {
  await prisma.user.upsert({
    where: {
      email: WORKLIST_ADMIN_EMAIL,
    },
    update: {
      name: "Admin Worklist Rumah Jengkar",
      role: UserRole.WORKLIST_ADMIN,
      passwordHash: hashPassword(WORKLIST_ADMIN_PASSWORD),
      authUserId: null,
      isActive: true,
      archivedAt: null,
    },
    create: {
      name: "Admin Worklist Rumah Jengkar",
      email: WORKLIST_ADMIN_EMAIL,
      role: UserRole.WORKLIST_ADMIN,
      passwordHash: hashPassword(WORKLIST_ADMIN_PASSWORD),
      authUserId: null,
      isActive: true,
    },
  });

  console.log(`Worklist admin ready: ${WORKLIST_ADMIN_EMAIL}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
