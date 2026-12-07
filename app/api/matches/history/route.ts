import { getMatchingAuth, internalError, noStoreJson } from "@/lib/matching/api";

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;

  const membershipResult = await auth.supabase.from("match_members")
    .select("match_id")
    .eq("user_id", auth.user.id)
    .order("joined_at", { ascending: false })
    .limit(50);
  if (membershipResult.error) return internalError("load match history membership", membershipResult.error.message);
  const matchIds = [...new Set(membershipResult.data.map((membership) => membership.match_id))];
  if (matchIds.length === 0) return noStoreJson({ success: true, history: [] });

  const memberIdsResult = await auth.supabase.from("match_members")
    .select("user_id")
    .in("match_id", matchIds);
  if (memberIdsResult.error) return internalError("load match history roster ids", memberIdsResult.error.message);
  const memberUserIds = [...new Set(memberIdsResult.data.map((member) => member.user_id))];
  const [matches, memberships, profiles, quality] = await Promise.all([
    auth.supabase.from("matches")
      .select("id, match_code, status, team_leader_user_id, created_at, found_at, completed_at, disputed_at")
      .in("id", matchIds)
      .order("found_at", { ascending: false }),
    auth.supabase.from("match_members")
      .select("match_id, user_id, membership_status, joined_at")
      .in("match_id", matchIds)
      .order("joined_at"),
    auth.supabase.from("player_profiles")
      .select("user_id, display_name")
      .in("user_id", memberUserIds),
    auth.supabase.from("match_quality_snapshots")
      .select("match_id, rank_score, skill_score, role_score, total_score, score_confidence, role_relaxation_stage, compatibility_status, explanation_json, input_snapshot_json")
      .in("match_id", matchIds),
  ]);
  const queryError = matches.error ?? memberships.error ?? profiles.error ?? quality.error;
  if (queryError) return internalError("load match history", queryError.message);

  const names = new Map((profiles.data ?? []).map((profile) => [profile.user_id, profile.display_name]));
  const qualities = new Map((quality.data ?? []).map((snapshot) => [snapshot.match_id, snapshot]));
  const membersByMatch = new Map<string, Array<{
    userId: string;
    displayName: string;
    isLeader: boolean;
    membershipStatus: string;
  }>>();
  for (const member of memberships.data ?? []) {
    const roster = membersByMatch.get(member.match_id) ?? [];
    roster.push({
      userId: member.user_id,
      displayName: names.get(member.user_id) ?? "ผู้เล่น",
      isLeader: matches.data?.find((match) => match.id === member.match_id)?.team_leader_user_id === member.user_id,
      membershipStatus: member.membership_status,
    });
    membersByMatch.set(member.match_id, roster);
  }

  return noStoreJson({
    success: true,
    history: (matches.data ?? []).map((match) => ({
      ...match,
      members: membersByMatch.get(match.id) ?? [],
      quality: qualities.get(match.id) ?? null,
    })),
  });
}
