import { z } from "zod";
import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();
const disputeSchema = z.object({ reason: z.string().trim().min(10).max(2000) });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return matchingErrorResponse("ไม่พบ Match", 404);
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return noStoreJson({ success: false, error: "Request JSON ไม่ถูกต้อง" }, 400);
  }
  const parsed = disputeSchema.safeParse(payload);
  if (!parsed.success) {
    return noStoreJson({ success: false, error: parsed.error.issues[0]?.message ?? "ข้อมูลข้อโต้แย้งไม่ถูกต้อง" }, 400);
  }
  const result = await auth.supabase.rpc("dispute_my_match", { p_match_id: id, p_reason: parsed.data.reason });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as { disputeId: string; status: string }) }, 201);
}
