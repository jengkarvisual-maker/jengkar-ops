import { NextResponse } from "next/server";
import { z } from "zod";

import {
  plannerEventPayloadSchema,
  processPlannerWebhookPayload,
  verifyPlannerWebhookSignature,
} from "@/lib/planner-sync";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const verification = verifyPlannerWebhookSignature({
    rawBody,
    timestamp: request.headers.get("x-planner-timestamp"),
    signature: request.headers.get("x-planner-signature"),
  });

  if (!verification.ok) {
    return NextResponse.json({ error: verification.reason }, { status: 401 });
  }

  try {
    const payload = plannerEventPayloadSchema.parse(JSON.parse(rawBody));
    const result = await processPlannerWebhookPayload(payload);

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Payload Planner tidak valid." }, { status: 400 });
    }

    console.error("[planner-webhook] failed to process event", error);
    return NextResponse.json({ error: "Webhook Planner belum bisa diproses." }, { status: 500 });
  }
}
