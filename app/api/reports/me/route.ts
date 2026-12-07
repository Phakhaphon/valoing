import { getMatchingAuth, internalError, noStoreJson } from "@/lib/matching/api";

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.from("player_reports")
    .select("id, match_id, reported_user_id, category, description, status, submitted_at, updated_at, closed_at")
    .eq("reporter_user_id", auth.user.id)
    .order("submitted_at", { ascending: false })
    .limit(100);
  if (result.error) return internalError("load own player reports", result.error.message);
  return noStoreJson({ success: true, reports: result.data });
}
