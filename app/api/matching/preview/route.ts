import { getMatchingAuth, internalError, noStoreJson } from "@/lib/matching/api";

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const [profile, rank, roles, skill, party, config] = await Promise.all([
    auth.supabase.from("player_profiles").select("display_name, region").eq("user_id", auth.user.id).maybeSingle(),
    auth.supabase.from("player_rank_snapshots")
      .select("rank_tier, rank_tier_index, rr, verification_status, recorded_at")
      .eq("user_id", auth.user.id)
      .order("recorded_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    auth.supabase.from("player_role_preferences")
      .select("role_id, preference_order")
      .eq("user_id", auth.user.id)
      .order("preference_order"),
    auth.supabase.from("player_skill_snapshots")
      .select("kad_ratio, period_end, created_at")
      .eq("user_id", auth.user.id)
      .not("kad_ratio", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    auth.supabase.from("party_members")
      .select("party_id")
      .eq("user_id", auth.user.id)
      .eq("membership_status", "ACTIVE")
      .maybeSingle(),
    auth.supabase.from("matching_configurations")
      .select("config_json")
      .eq("config_key", "smart_matching")
      .eq("is_active", true)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const queryError = profile.error ?? rank.error ?? roles.error ?? skill.error ?? party.error ?? config.error;
  if (queryError) return internalError("load matching preview", queryError.message);
  if (!config.data) return internalError("load matching preview", "active configuration missing");
  const roleData = roles.data ?? [];
  const configJson = config.data.config_json as {
    rankFreshnessDays?: number;
    skillFreshnessDays?: number;
  };
  const rankFreshnessDays = configJson.rankFreshnessDays ?? 30;
  const skillFreshnessDays = configJson.skillFreshnessDays ?? 90;

  let compatibility: unknown = {
    status: "UNKNOWN",
    ruleVersion: null,
    missingData: ["verified_competitive_rule_set"],
  };
  let compatibilityUserIds = [auth.user.id];
  if (party.data) {
    const partyMembers = await auth.supabase.from("party_members")
      .select("user_id")
      .eq("party_id", party.data.party_id)
      .eq("membership_status", "ACTIVE");
    if (partyMembers.error) return internalError("load matching preview party", partyMembers.error.message);
    compatibilityUserIds = partyMembers.data.map((member) => member.user_id);
  }
  if (party.data) {
    const result = await auth.supabase.rpc("get_matching_compatibility", { p_user_ids: compatibilityUserIds });
    if (result.error) return internalError("load matching preview compatibility", result.error.message);
    compatibility = result.data;
  }
  const rankIsFresh = Boolean(
    rank.data?.rank_tier_index !== null &&
    rank.data?.recorded_at &&
    Date.parse(rank.data.recorded_at) <= Date.now() &&
    Date.now() - Date.parse(rank.data.recorded_at) <= rankFreshnessDays * 86_400_000,
  );
  const skillIsFresh = Boolean(
    skill.data?.period_end &&
    Date.parse(skill.data.period_end) <= Date.now() &&
    Date.now() - Date.parse(skill.data.period_end) <= skillFreshnessDays * 86_400_000,
  );
  return noStoreJson({
    success: true,
    profile: profile.data,
    rank: rank.data ? { ...rank.data, freshness: rankIsFresh ? "FRESH" : "STALE_OR_UNKNOWN" } : null,
    roles: roleData,
    kda: skill.data ? { kad_ratio: skill.data.kad_ratio, freshness: skillIsFresh ? "FRESH" : "STALE_OR_UNKNOWN" } : null,
    compatibility,
    needsUpdate: [
      ...(!rankIsFresh ? ["rank"] : []),
      ...(roleData.length < 2 ? ["role_preferences"] : []),
      ...(!skillIsFresh ? ["kda"] : []),
    ],
  });
}
