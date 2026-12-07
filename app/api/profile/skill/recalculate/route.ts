import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

export async function POST() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.rpc("recalculate_my_skill_score");
  if (result.error) return matchingErrorResponse(result.error.message);
  if (!result.data || typeof result.data !== "object") {
    return internalError("recalculate skill score", "database returned an invalid response");
  }
  return noStoreJson({ success: true, ...(result.data as Record<string, unknown>) });
}
