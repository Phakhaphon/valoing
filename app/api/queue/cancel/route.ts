import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

export async function POST() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.rpc("cancel_my_queue");
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as { status: string }) });
}
