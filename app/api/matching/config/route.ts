import { getMatchingAuth, internalError, noStoreJson } from "@/lib/matching/api";

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.from("matching_configurations")
    .select("config_key, version, config_json, created_at")
    .eq("config_key", "smart_matching")
    .eq("is_active", true)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (result.error) return internalError("load matching configuration", result.error.message);
  if (!result.data) return internalError("load matching configuration", "active configuration missing");
  return noStoreJson({ success: true, configuration: result.data });
}
