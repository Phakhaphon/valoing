import { z } from "zod";
import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const userIdSchema = z.string().uuid();

export async function DELETE(_request: Request, context: { params: Promise<{ userId: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { userId } = await context.params;
  if (!userIdSchema.safeParse(userId).success) {
    return noStoreJson({ success: false, error: "User ID ไม่ถูกต้อง" }, 400);
  }
  const result = await auth.supabase.rpc("unblock_player", { p_blocked_user_id: userId });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as Record<string, unknown>) });
}
