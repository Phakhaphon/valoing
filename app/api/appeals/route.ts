import { z } from "zod";
import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const appealSchema = z.object({
  sanctionId: z.string().uuid(),
  reason: z.string().trim().min(10).max(2000),
});

export async function POST(request: Request) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return noStoreJson({ success: false, error: "Request JSON ไม่ถูกต้อง" }, 400);
  }
  const parsed = appealSchema.safeParse(payload);
  if (!parsed.success) {
    return noStoreJson({ success: false, error: parsed.error.issues[0]?.message ?? "ข้อมูลอุทธรณ์ไม่ถูกต้อง" }, 400);
  }
  const result = await auth.supabase.rpc("submit_moderation_appeal", {
    p_sanction_id: parsed.data.sanctionId,
    p_reason: parsed.data.reason,
  });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as { appealId: string; status: string }) }, 201);
}
