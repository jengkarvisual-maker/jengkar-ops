import { NextResponse } from "next/server";

import { requireAuthenticatedUser } from "@/lib/auth";
import {
  getPlannerCalendarItems,
  getPlannerCalendarVersion,
} from "@/lib/planner-sync";

export const dynamic = "force-dynamic";

function parseDateParam(value: string | null) {
  if (!value) return undefined;
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export async function GET(request: Request) {
  await requireAuthenticatedUser();

  const params = new URL(request.url).searchParams;
  const range = {
    start: parseDateParam(params.get("start")),
    end: parseDateParam(params.get("end")),
  };
  const [items, version] = await Promise.all([
    getPlannerCalendarItems(range),
    getPlannerCalendarVersion(range),
  ]);

  return NextResponse.json({ items, version });
}
