import { z } from "zod";
import { getMatchingAuth, internalError, noStoreJson } from "@/lib/matching/api";

const optionalMetric = z.number().finite().min(0).nullable().optional();
const skillSnapshotSchema = z.object({
  killsAvg: optionalMetric,
  deathsAvg: optionalMetric,
  assistsAvg: optionalMetric,
  kd: optionalMetric,
  kad: optionalMetric,
  winRate: z.number().finite().min(0).max(100).nullable().optional(),
  headshotRate: z.number().finite().min(0).max(100).nullable().optional(),
  acs: optionalMetric,
  matchCount: z.number().int().min(1).max(10000),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
}).refine((value) =>
  value.killsAvg != null || value.deathsAvg != null || value.assistsAvg != null ||
  value.kd != null || value.kad != null || value.winRate != null ||
  value.headshotRate != null || value.acs != null,
{ message: "กรอก Metric อย่างน้อยหนึ่งรายการ" })
  .refine((value) => Date.parse(value.periodEnd) <= Date.now(), {
    path: ["periodEnd"],
    message: "ช่วงเวลาสถิติห้ามอยู่ในอนาคต",
  })
  .refine((value) => Date.parse(value.periodEnd) >= Date.parse(value.periodStart), {
    path: ["periodEnd"],
    message: "วันสิ้นสุดต้องอยู่หลังวันเริ่มต้น",
  });

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;

  const [snapshotResult, scoreResult] = await Promise.all([
    auth.supabase.from("player_skill_snapshots")
      .select("id, kills_avg, deaths_avg, assists_avg, kd_ratio, kad_ratio, win_rate, headshot_rate, acs, match_count, period_start, period_end, data_source, verified_at, created_at")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    auth.supabase.from("player_skill_scores")
      .select("skill_score, confidence_score, scoring_version, source_snapshot_id, calculated_at")
      .eq("user_id", auth.user.id)
      .order("calculated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (snapshotResult.error || scoreResult.error) {
    return internalError("load player skill data", snapshotResult.error?.message ?? scoreResult.error?.message ?? "query failed");
  }
  return noStoreJson({
    success: true,
    snapshot: snapshotResult.data,
    score: scoreResult.data,
  });
}

export async function POST(request: Request) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return noStoreJson({ success: false, error: "Request JSON ไม่ถูกต้อง" }, 400);
  }
  const parsed = skillSnapshotSchema.safeParse(payload);
  if (!parsed.success) {
    return noStoreJson({
      success: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูล Skill Snapshot ไม่ถูกต้อง",
    }, 400);
  }
  const data = parsed.data;
  const kills = data.killsAvg ?? null;
  const deaths = data.deathsAvg ?? null;
  const assists = data.assistsAvg ?? null;
  const kd = data.kd ?? (kills !== null && deaths !== null && deaths > 0 ? kills / deaths : null);
  const kad = data.kad ?? (kills !== null && assists !== null && deaths !== null && deaths > 0
    ? (kills + assists) / deaths
    : null);
  const result = await auth.supabase.from("player_skill_snapshots").insert({
    user_id: auth.user.id,
    kills_avg: kills,
    deaths_avg: deaths,
    assists_avg: assists,
    kd_ratio: kd,
    kad_ratio: kad,
    win_rate: data.winRate == null ? null : data.winRate / 100,
    headshot_rate: data.headshotRate == null ? null : data.headshotRate / 100,
    acs: data.acs ?? null,
    match_count: data.matchCount,
    period_start: data.periodStart,
    period_end: data.periodEnd,
    data_source: "USER_PROVIDED",
    verified_at: null,
  }).select("id").single();
  if (result.error) return internalError("save player skill snapshot", result.error.message);
  return noStoreJson({ success: true, snapshotId: result.data.id }, 201);
}
