import { z } from "zod";
import { decryptPartyInvite, PartyInviteEncryptionError } from "@/lib/party/invite-crypto";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return matchingErrorResponse("ไม่พบ Match", 404);

  const result = await auth.supabase.rpc("get_match_invite", { p_match_id: id });
  if (result.error) return matchingErrorResponse(result.error.message);
  const data = result.data as { encryptedValue?: unknown; valueType?: unknown } | null;
  if (typeof data?.encryptedValue !== "string" || typeof data.valueType !== "string") {
    return internalError("read match invite", "database returned an invalid invite");
  }
  try {
    return noStoreJson({
      success: true,
      invite: decryptPartyInvite(data.encryptedValue),
      valueType: data.valueType,
    });
  } catch (error) {
    if (error instanceof PartyInviteEncryptionError) return matchingErrorResponse("MATCH_INVITE_UNAVAILABLE", 410);
    throw error;
  }
}
