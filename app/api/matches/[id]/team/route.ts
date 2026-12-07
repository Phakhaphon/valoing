import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return matchingErrorResponse("ไม่พบ Match", 404);

  const result = await auth.supabase
    .from("match_members")
    .select("user_id, membership_status")
    .eq("match_id", id)
    .order("joined_at");
  if (result.error) return internalError("load match roster", result.error.message);
  if (result.data.length === 0) return matchingErrorResponse("MATCH_ACCESS_DENIED");

  const userIds = result.data.map((member) => member.user_id);
  const [profiles, match] = await Promise.all([
    auth.supabase.from("player_profiles").select("user_id, display_name").in("user_id", userIds),
    auth.supabase.from("matches").select("status, team_leader_user_id").eq("id", id).maybeSingle(),
  ]);
  if (profiles.error || match.error) {
    return internalError("load match player details", profiles.error?.message ?? match.error?.message ?? "query failed");
  }
  const matchData = match.data;
  if (!matchData) return matchingErrorResponse("MATCH_ACCESS_DENIED");

  const displayNames = new Map(profiles.data.map((profile) => [profile.user_id, profile.display_name]));
  return noStoreJson({
    success: true,
    matchStatus: matchData.status,
    members: result.data.map((member) => ({
      userId: member.user_id,
      displayName: displayNames.get(member.user_id) ?? "ผู้เล่น",
      isLeader: member.user_id === matchData.team_leader_user_id,
      membershipStatus: member.membership_status,
    })),
  });
}
