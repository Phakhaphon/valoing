import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const blockSchema = z.object({
  userId: z.string().uuid(),
  reasonCategory: z.enum(["HARASSMENT", "UNWANTED_CONTACT", "OTHER"]).nullable().optional(),
});

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.rpc("get_my_block_list");
  if (result.error) return internalError("load player block list", result.error.message);
  return noStoreJson({ success: true, blocks: result.data });
}

export async function POST(request: Request) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return noStoreJson({ success: false, error: "Request JSON ไม่ถูกต้อง" }, 400);
  }
  const parsed = blockSchema.safeParse(payload);
  if (!parsed.success) {
    return noStoreJson({ success: false, error: parsed.error.issues[0]?.message ?? "ข้อมูล Block ไม่ถูกต้อง" }, 400);
  }
  const result = await auth.supabase.rpc("block_player", {
    p_blocked_user_id: parsed.data.userId,
    p_reason_category: parsed.data.reasonCategory ?? null,
  });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as Record<string, unknown>) });
}
