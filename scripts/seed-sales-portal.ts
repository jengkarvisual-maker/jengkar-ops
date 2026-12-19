import { SalesPortalRole, UserRole } from "@prisma/client";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

if (existsSync(".env.local")) {
  loadEnvFile(".env.local");
}

import { hashPassword } from "../lib/passwords";
import { prisma } from "../lib/prisma";

const adminPassword = process.env.SALES_ADMIN_INITIAL_PASSWORD?.trim();
const ownerPassword = process.env.SALES_OWNER_INITIAL_PASSWORD?.trim();

if (!adminPassword || !ownerPassword) {
  throw new Error(
    "SALES_ADMIN_INITIAL_PASSWORD dan SALES_OWNER_INITIAL_PASSWORD wajib diisi saat seed.",
  );
}

const accounts = [
  { username: "admin01", name: "Sales Admin 01", role: SalesPortalRole.ADMIN, password: adminPassword },
  { username: "admin02", name: "Sales Admin 02", role: SalesPortalRole.ADMIN, password: adminPassword },
  { username: "admin03", name: "Sales Admin 03", role: SalesPortalRole.ADMIN, password: adminPassword },
  {
    username: "owner.sales",
    name: "Owner Sales",
    role: SalesPortalRole.OWNER_VIEWER,
    password: ownerPassword,
  },
] as const;

const brands = [
  ["jengkar-media", "Jengkar Media"],
  ["bliss-by-puy", "Bliss by Puy"],
  ["thephotoworks", "thephotoworks"],
  ["photohomestudio", "photohomestudio"],
  ["jengkar-visual", "Jengkar Visual"],
  ["waju-attire", "Waju Attire"],
] as const;

async function main() {
  for (const account of accounts) {
    const user = await prisma.user.upsert({
      where: { username: account.username },
      create: {
        username: account.username,
        email: `${account.username.replace(".", "-")}@sales.rumahjengkar.local`,
        name: account.name,
        role: UserRole.SALES_PORTAL,
        isActive: true,
        passwordHash: hashPassword(account.password),
      },
      update: {
        name: account.name,
        role: UserRole.SALES_PORTAL,
        isActive: true,
        passwordHash: hashPassword(account.password),
      },
    });

    await prisma.salesPortalMembership.upsert({
      where: { userId: user.id },
      create: { userId: user.id, role: account.role },
      update: { role: account.role, isActive: true },
    });
  }

  for (const [slug, name] of brands) {
    await prisma.salesPortalBrand.upsert({
      where: { slug },
      create: { slug, name },
      update: { name, isActive: true, deletedAt: null },
    });
  }

  console.log(`Sales portal siap: ${accounts.length} akun dan ${brands.length} brand.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
