import { getMatchingAuth, internalError, noStoreJson } from "@/lib/matching/api";

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.from("player_feedback")
    .select("id, match_id, target_user_id, category, rating, comment, created_at, updated_at")
    .eq("reviewer_user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (result.error) return internalError("load submitted player feedback", result.error.message);
  return noStoreJson({ success: true, feedback: result.data });
}
