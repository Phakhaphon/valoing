import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const stateSchema = z.object({
  status: z.string(),
  queueId: z.string().uuid().nullable().optional(),
  queueType: z.string().nullable().optional(),
  partyId: z.string().uuid().nullable().optional(),
  memberCount: z.number().nullable().optional(),
  createdAt: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  matchId: z.string().uuid().nullable().optional(),
  matchCode: z.string().nullable().optional(),
  matchStatus: z.string().nullable().optional(),
  matchExpiresAt: z.string().nullable().optional(),
});

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;

  const stateResult = await auth.supabase.rpc("get_my_matching_state");
  if (stateResult.error) return matchingErrorResponse(stateResult.error.message, 500);
  const parsedState = stateSchema.safeParse(stateResult.data);
  if (!parsedState.success) return internalError("read queue state", "database returned an invalid state");
  const state = parsedState.data;
  if (state.status === "IDLE" || !state.queueId) return noStoreJson({ success: true, status: "IDLE" });

  const membersResult = await auth.supabase
    .from("matching_queue_members")
    .select("user_id")
    .eq("queue_id", state.queueId)
    .eq("membership_status", "ACTIVE");
  if (membersResult.error) return internalError("load queue members", membersResult.error.message);
  const userIds = membersResult.data.map((member) => member.user_id);
  const profilesResult = userIds.length
    ? await auth.supabase.from("player_profiles").select("user_id, display_name").in("user_id", userIds)
    : { data: [], error: null };
  if (profilesResult.error) return internalError("load queue roster", profilesResult.error.message);

  const profiles = new Map(profilesResult.data.map((profile) => [profile.user_id, profile.display_name]));
  return noStoreJson({
    success: true,
    ...state,
    members: userIds.map((userId) => ({
      userId,
      displayName: profiles.get(userId) ?? "ผู้เล่น",
    })),
  });
}
