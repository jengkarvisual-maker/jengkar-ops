"use server";

import { hashPassword, getLegacySeedPassword, verifyPassword } from "@/lib/passwords";
import { prisma } from "@/lib/prisma";
import { clearLocalSession, createLocalSession } from "@/lib/session";
import { getAuthenticatedHome } from "@/lib/auth";
import { findUserByIdentifierWithArchiveState } from "@/lib/user-archiving";

export type LoginActionState = {
  error: string | null;
  redirectTo?: string | null;
};

export type SignOutActionState = {
  error: string | null;
  redirectTo?: string | null;
};

export async function loginAction(
  _previousState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const identifier = String(formData.get("identifier") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "").trim();

  if (!identifier || !password) {
    return {
      error: "Email atau username dan password wajib diisi.",
      redirectTo: null,
    };
  }

  try {
    const existingProfile = await findUserByIdentifierWithArchiveState(identifier);

    if (!existingProfile) {
      console.warn("[ops-login] profile not found", { identifier });
      return {
        error: "Login gagal. Pastikan email dan password sudah benar.",
        redirectTo: null,
      };
    }

    if (!existingProfile.isActive) {
      return {
        error:
          "Akun ini sudah dinonaktifkan dari tim aktif Rumah Jengkar. Hubungi owner atau admin bila masih perlu akses.",
        redirectTo: null,
      };
    }

    const userWithPassword = await prisma.user.findUnique({
      where: {
        id: existingProfile.id,
      },
      select: {
        id: true,
        passwordHash: true,
      },
    });

    if (!userWithPassword) {
      console.warn("[ops-login] user password row not found", {
        identifier,
        userId: existingProfile.id,
      });
      return {
        error: "Login gagal. Pastikan email dan password sudah benar.",
        redirectTo: null,
      };
    }

    const isPasswordValid = verifyPassword(password, userWithPassword.passwordHash);
    const legacySeedPassword = getLegacySeedPassword(existingProfile.email);
    const isLegacySeedPasswordValid =
      !userWithPassword.passwordHash && legacySeedPassword === password;

    if (!isPasswordValid && !isLegacySeedPasswordValid) {
      return {
        error: "Login gagal. Pastikan email dan password sudah benar.",
        redirectTo: null,
      };
    }

    if (isLegacySeedPasswordValid) {
      await prisma.user.update({
        where: {
          id: userWithPassword.id,
        },
        data: {
          passwordHash: hashPassword(password),
        },
      });
    }

    await createLocalSession(existingProfile.id);

    return {
      error: null,
      redirectTo: getAuthenticatedHome(existingProfile.role),
    };
  } catch (error) {
    console.error("[ops-login] login action failed", { identifier, error });
    return {
      error:
        "Login belum berhasil karena server sedang gagal memproses sesi. Silakan coba lagi atau hubungi admin.",
      redirectTo: null,
    };
  }
}

export async function signOutAction(): Promise<SignOutActionState> {
  await clearLocalSession();

  return {
    error: null,
    redirectTo: "/login",
  };
}
