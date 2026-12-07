import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const partyIdSchema = z.string().uuid();

export async function GET(request: Request) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const partyIdValue = new URL(request.url).searchParams.get("partyId");
  let userIds = [auth.user.id];
  if (partyIdValue) {
    const partyId = partyIdSchema.safeParse(partyIdValue);
    if (!partyId.success) return matchingErrorResponse("COMPATIBILITY_REQUEST_INVALID", 400);
    const ownMembership = await auth.supabase.from("party_members")
      .select("party_id")
      .eq("user_id", auth.user.id)
      .eq("party_id", partyId.data)
      .eq("membership_status", "ACTIVE")
      .maybeSingle();
    if (ownMembership.error) return internalError("authorize compatibility preview", ownMembership.error.message);
    if (!ownMembership.data) return matchingErrorResponse("COMPATIBILITY_ACCESS_DENIED", 403);
    const roster = await auth.supabase.from("party_members")
      .select("user_id")
      .eq("party_id", partyId.data)
      .eq("membership_status", "ACTIVE");
    if (roster.error) return internalError("load compatibility roster", roster.error.message);
    userIds = roster.data.map((member) => member.user_id);
  }

  const result = await auth.supabase.rpc("get_matching_compatibility", { p_user_ids: userIds });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, compatibility: result.data });
}
