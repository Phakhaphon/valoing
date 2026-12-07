import { z } from "zod";
import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();
const decisionSchema = z.object({
  decision: z.enum(["UPHELD", "REVERSED", "MODIFIED"]),
  reason: z.string().trim().min(10).max(2000),
  newExpiresAt: z.string().datetime().nullable().optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return noStoreJson({ success: false, error: "Appeal ID ไม่ถูกต้อง" }, 400);
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return noStoreJson({ success: false, error: "Request JSON ไม่ถูกต้อง" }, 400);
  }
  const parsed = decisionSchema.safeParse(payload);
  if (!parsed.success) {
    return noStoreJson({ success: false, error: parsed.error.issues[0]?.message ?? "ผลอุทธรณ์ไม่ถูกต้อง" }, 400);
  }
  const result = await auth.supabase.rpc("decide_moderation_appeal", {
    p_appeal_id: id,
    p_decision: parsed.data.decision,
    p_reason: parsed.data.reason,
    p_new_expires_at: parsed.data.newExpiresAt ?? null,
  });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as Record<string, unknown>) });
}
