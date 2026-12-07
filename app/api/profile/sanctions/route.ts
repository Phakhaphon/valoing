import { getMatchingAuth, internalError, noStoreJson } from "@/lib/matching/api";

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.from("user_sanctions")
    .select("id, sanction_type, reason_code, starts_at, expires_at, revoked_at, created_at")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });
  if (result.error) return internalError("load own sanctions", result.error.message);
  return noStoreJson({ success: true, sanctions: result.data });
}
