import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

export async function GET(request: Request) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const status = new URL(request.url).searchParams.get("status") ?? "SUBMITTED";
  const result = await auth.supabase.rpc("get_moderation_appeals", { p_status: status });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, appeals: result.data });
}
