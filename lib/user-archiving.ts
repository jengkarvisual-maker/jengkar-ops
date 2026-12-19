import { EmployeePersonalityType, type Prisma, UserRole } from "@prisma/client";
import { cache } from "react";

import { EXCLUDED_OPERATIONAL_EMAILS } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export type UserArchiveAwareRecord = {
  id: string;
  name: string;
  email: string;
  username: string | null;
  role: UserRole;
  authUserId: string | null;
  isActive: boolean;
  employeeQuote: string | null;
  employeePersonalityType: EmployeePersonalityType | null;
};

const LEGACY_ARCHIVED_EMAIL_PREFIX = "archived+";

export function isLegacyArchivedEmail(email: string) {
  return email.toLowerCase().startsWith(LEGACY_ARCHIVED_EMAIL_PREFIX);
}

export function buildLegacyArchivedEmail(email: string, userId: string) {
  const timestamp = new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);
  return `${LEGACY_ARCHIVED_EMAIL_PREFIX}${timestamp}.${userId}.${email}`.toLowerCase();
}

export const hasUserArchivingColumns = cache(async () => {
  try {
    const rows = await prisma.$queryRaw<Array<{ column_name: string }>>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'User'
        AND column_name IN ('isActive', 'archivedAt')
    `;

    const availableColumns = new Set(rows.map((row) => row.column_name));
    return availableColumns.has("isActive") && availableColumns.has("archivedAt");
  } catch (error) {
    console.error("[user-archiving] failed to inspect schema columns", error);
    return false;
  }
});

export async function buildActiveKaryawanWhere(userId?: string): Promise<Prisma.UserWhereInput> {
  const andFilters: Prisma.UserWhereInput[] = [
    {
      email: {
        notIn: [...EXCLUDED_OPERATIONAL_EMAILS],
      },
    },
  ];

  const where: Prisma.UserWhereInput = {
    role: UserRole.KARYAWAN,
    AND: andFilters,
  };

  if (userId) {
    where.id = userId;
  }

  if (await hasUserArchivingColumns()) {
    where.isActive = true;
  } else {
    andFilters.push({
      email: {
        not: {
          startsWith: LEGACY_ARCHIVED_EMAIL_PREFIX,
        },
      },
    });
  }

  return where;
}

export async function buildResettableUsersWhere(role: UserRole): Promise<Prisma.UserWhereInput> {
  const where: Prisma.UserWhereInput =
    role === UserRole.OWNER
      ? {
          role: {
            in: [UserRole.ADMIN, UserRole.KARYAWAN],
          },
        }
      : {
          role: UserRole.KARYAWAN,
        };

  if (await hasUserArchivingColumns()) {
    where.isActive = true;
  } else {
    where.email = {
      not: {
        startsWith: LEGACY_ARCHIVED_EMAIL_PREFIX,
      },
    };
  }

  return where;
}

export async function findUserByEmailWithArchiveState(
  email: string,
): Promise<UserArchiveAwareRecord | null> {
  if (await hasUserArchivingColumns()) {
    return prisma.user.findUnique({
      where: {
        email,
      },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        role: true,
        authUserId: true,
        isActive: true,
        employeeQuote: true,
        employeePersonalityType: true,
      },
    });
  }

  const user = await prisma.user.findUnique({
    where: {
      email,
    },
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      role: true,
      authUserId: true,
      employeeQuote: true,
      employeePersonalityType: true,
    },
  });

  return user
    ? {
        ...user,
        isActive: !isLegacyArchivedEmail(user.email),
      }
    : null;
}

export async function findUserByIdWithArchiveState(
  id: string,
): Promise<UserArchiveAwareRecord | null> {
  if (await hasUserArchivingColumns()) {
    return prisma.user.findUnique({
      where: {
        id,
      },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        role: true,
        authUserId: true,
        isActive: true,
        employeeQuote: true,
        employeePersonalityType: true,
      },
    });
  }

  const user = await prisma.user.findUnique({
    where: {
      id,
    },
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      role: true,
      authUserId: true,
      employeeQuote: true,
      employeePersonalityType: true,
    },
  });

  return user
    ? {
        ...user,
        isActive: !isLegacyArchivedEmail(user.email),
      }
    : null;
}

export async function findUserByIdentifierWithArchiveState(
  identifier: string,
): Promise<UserArchiveAwareRecord | null> {
  const normalizedIdentifier = identifier.trim().toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: normalizedIdentifier },
        { username: normalizedIdentifier },
      ],
    },
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      role: true,
      authUserId: true,
      isActive: true,
      employeeQuote: true,
      employeePersonalityType: true,
    },
  });

  return user && !isLegacyArchivedEmail(user.email) ? user : null;
}
