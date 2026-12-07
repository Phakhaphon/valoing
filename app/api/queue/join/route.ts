import { randomUUID } from "node:crypto";
import { z } from "zod";
import { NextResponse } from "next/server";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const queueResultSchema = z.object({
  queueId: z.string().uuid(),
  status: z.string(),
  queueType: z.string().optional(),
  memberCount: z.number().optional(),
  matchId: z.string().uuid().nullable().optional(),
});
const requestSchema = z.discriminatedUnion("queueType", [
  z.object({
    queueType: z.literal("SOLO"),
    idempotencyKey: z.string().uuid().optional(),
  }),
  z.object({
    queueType: z.literal("PARTY"),
    partyId: z.string().uuid(),
    idempotencyKey: z.string().uuid().optional(),
  }),
]);

export async function POST(request: Request) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Request JSON ไม่ถูกต้อง" }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "ข้อมูลเข้าคิวไม่ถูกต้อง" }, { status: 400 });
  }

  const idempotencyKey = parsed.data.idempotencyKey ?? randomUUID();
  let result;
  if (parsed.data.queueType === "SOLO") {
    const rpc = await auth.supabase.rpc("join_solo_queue", {
      p_idempotency_key: idempotencyKey,
      p_encrypted_invite: null,
      p_value_type: null,
      p_timeout_minutes: 30,
    });
    if (rpc.error) return matchingErrorResponse(rpc.error.message);
    result = rpc.data;
  } else {
    const rpc = await auth.supabase.rpc("join_party_queue", {
      p_party_id: parsed.data.partyId,
      p_idempotency_key: idempotencyKey,
      p_timeout_minutes: 30,
    });
    if (rpc.error) return matchingErrorResponse(rpc.error.message);
    result = rpc.data;
  }

  const queueResult = queueResultSchema.safeParse(result);
  if (!queueResult.success) {
    return internalError("join queue", "database returned an invalid response");
  }

  return noStoreJson({
    success: true,
    queueId: queueResult.data.queueId,
    status: queueResult.data.status,
    queueType: queueResult.data.queueType ?? parsed.data.queueType,
    memberCount: queueResult.data.memberCount ?? (parsed.data.queueType === "SOLO" ? 1 : null),
    matchId: queueResult.data.matchId ?? null,
  }, 201);
}
