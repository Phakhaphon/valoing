import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return matchingErrorResponse("ไม่พบ Match", 404);
  const memberCheck = await auth.supabase.rpc("is_match_member", { p_match_id: id });
  if (memberCheck.error) return internalError("authorize match history", memberCheck.error.message);
  if (!memberCheck.data) return matchingErrorResponse("MATCH_ACCESS_DENIED");

  const [match, members, quality, completion, dispute] = await Promise.all([
    auth.supabase.from("matches")
      .select("id, match_code, status, team_leader_user_id, created_at, found_at, completed_at, disputed_at")
      .eq("id", id)
      .maybeSingle(),
    auth.supabase.from("match_members")
      .select("user_id, membership_status, joined_at")
      .eq("match_id", id)
      .order("joined_at"),
    auth.supabase.from("match_quality_snapshots")
      .select("rank_score, skill_score, role_score, total_score, score_confidence, role_relaxation_stage, compatibility_status, explanation_json, input_snapshot_json")
      .eq("match_id", id)
      .maybeSingle(),
    auth.supabase.from("match_completions")
      .select("status, confirmed_at")
      .eq("match_id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle(),
    auth.supabase.from("match_disputes")
      .select("id, reason, status, created_at")
      .eq("match_id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle(),
  ]);
  const queryError = match.error ?? members.error ?? quality.error ?? completion.error ?? dispute.error;
  if (queryError) return internalError("load match history detail", queryError.message);
  if (!match.data) return matchingErrorResponse("MATCH_ACCESS_DENIED");
  const matchRow = match.data;

  const profileResult = await auth.supabase.from("player_profiles")
    .select("user_id, display_name")
    .in("user_id", (members.data ?? []).map((member) => member.user_id));
  if (profileResult.error) return internalError("load match history roster", profileResult.error.message);
  const names = new Map(profileResult.data.map((profile) => [profile.user_id, profile.display_name]));

  return noStoreJson({
    success: true,
    match: matchRow,
    members: (members.data ?? []).map((member) => ({
      userId: member.user_id,
      displayName: names.get(member.user_id) ?? "ผู้เล่น",
      isLeader: member.user_id === matchRow.team_leader_user_id,
      membershipStatus: member.membership_status,
      joinedAt: member.joined_at,
    })),
    quality: quality.data,
    myCompletion: completion.data,
    myDispute: dispute.data,
  });
}
