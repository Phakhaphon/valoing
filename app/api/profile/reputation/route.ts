import { getMatchingAuth, internalError, noStoreJson } from "@/lib/matching/api";

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.rpc("get_my_reputation");
  if (result.error) return internalError("calculate player reputation", result.error.message);
  return noStoreJson({ success: true, reputation: result.data });
}
