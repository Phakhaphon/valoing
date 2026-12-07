import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.rpc("get_moderation_audit_logs", { p_limit: 100 });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, logs: result.data });
}
