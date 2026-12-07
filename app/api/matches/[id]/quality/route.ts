import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return matchingErrorResponse("ไม่พบ Match", 404);

  const membership = await auth.supabase.rpc("is_match_member", { p_match_id: id });
  if (membership.error) return internalError("authorize match quality", membership.error.message);
  if (!membership.data) return matchingErrorResponse("MATCH_ACCESS_DENIED");

  const result = await auth.supabase.from("match_quality_snapshots")
    .select("rank_score, skill_score, role_score, total_score, score_confidence, role_relaxation_stage, compatibility_status, explanation_json, input_snapshot_json, created_at")
    .eq("match_id", id)
    .maybeSingle();
  if (result.error) return internalError("load match quality", result.error.message);
  return noStoreJson({ success: true, quality: result.data });
}
