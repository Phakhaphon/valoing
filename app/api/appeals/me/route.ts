import { getMatchingAuth, internalError, noStoreJson } from "@/lib/matching/api";

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.from("moderation_appeals")
    .select("id, sanction_id, reason, status, decision_reason, created_at, decided_at")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });
  if (result.error) return internalError("load own moderation appeals", result.error.message);
  return noStoreJson({ success: true, appeals: result.data });
}
