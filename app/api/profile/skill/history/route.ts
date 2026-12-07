import { getMatchingAuth, internalError, noStoreJson } from "@/lib/matching/api";

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;

  const scores = await auth.supabase.from("player_skill_scores")
    .select("id, skill_score, confidence_score, scoring_version, source_snapshot_id, calculated_at")
    .eq("user_id", auth.user.id)
    .order("calculated_at", { ascending: false })
    .limit(50);
  if (scores.error) return internalError("load skill score history", scores.error.message);
  const snapshotIds = scores.data.map((score) => score.source_snapshot_id);
  const snapshots = snapshotIds.length
    ? await auth.supabase.from("player_skill_snapshots")
      .select("id, match_count, data_source, period_start, period_end")
      .in("id", snapshotIds)
    : { data: [], error: null };
  if (snapshots.error) return internalError("load skill snapshot history", snapshots.error.message);
  const snapshotsById = new Map((snapshots.data ?? []).map((snapshot) => [snapshot.id, snapshot]));
  return noStoreJson({
    success: true,
    history: scores.data.map((score) => ({
      ...score,
      snapshot: snapshotsById.get(score.source_snapshot_id) ?? null,
    })),
  });
}
