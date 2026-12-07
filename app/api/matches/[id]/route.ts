import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return matchingErrorResponse("ไม่พบ Match", 404);

  const membership = await auth.supabase.rpc("is_match_member", { p_match_id: id });
  if (membership.error) return internalError("authorize match details", membership.error.message);
  if (!membership.data) return matchingErrorResponse("MATCH_ACCESS_DENIED");

  const result = await auth.supabase
    .from("matches")
    .select("id, match_code, status, team_leader_user_id, invite_owner_user_id, member_count, found_at, expires_at")
    .eq("id", id)
    .maybeSingle();
  if (result.error) return internalError("load match details", result.error.message);
  if (!result.data) return matchingErrorResponse("MATCH_ACCESS_DENIED");
  return noStoreJson({ success: true, match: result.data });
}
