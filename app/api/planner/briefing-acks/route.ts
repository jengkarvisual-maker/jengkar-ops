import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAuthenticatedUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { startOfDay } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ackSchema = z.object({
  briefingDate: z.coerce.date(),
  briefingType: z.string().trim().min(1).max(40),
});

export async function POST(request: Request) {
  const user = await requireAuthenticatedUser();

  try {
    const input = ackSchema.parse(await request.json());
    await prisma.plannerDailyBriefingAck.upsert({
      where: {
        userId_briefingDate_briefingType: {
          userId: user.id,
          briefingDate: startOfDay(input.briefingDate),
          briefingType: input.briefingType,
        },
      },
      create: {
        userId: user.id,
        briefingDate: startOfDay(input.briefingDate),
        briefingType: input.briefingType,
      },
      update: {
        acknowledgedAt: new Date(),
      },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Briefing belum bisa ditutup." }, { status: 400 });
  }
}
