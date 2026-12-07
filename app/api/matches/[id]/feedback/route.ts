import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();
const feedbackSchema = z.object({
  targetUserId: z.string().uuid(),
  category: z.enum(["TEAMWORK", "COMMUNICATION", "SPORTSMANSHIP", "RELIABILITY", "POSITIVE_EXPERIENCE"]),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  comment: z.string().trim().max(1000).nullable().optional(),
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return matchingErrorResponse("ไม่พบ Match", 404);
  const memberCheck = await auth.supabase.rpc("is_match_member", { p_match_id: id });
  if (memberCheck.error) return internalError("authorize match feedback", memberCheck.error.message);
  if (!memberCheck.data) return matchingErrorResponse("MATCH_ACCESS_DENIED");

  const [match, policy, feedback, members] = await Promise.all([
    auth.supabase.from("matches")
      .select("status, completed_at")
      .eq("id", id)
      .maybeSingle(),
    auth.supabase.from("trust_safety_policy_versions")
      .select("policy_json")
      .eq("is_active", true)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    auth.supabase.from("player_feedback")
      .select("target_user_id, category, rating, created_at")
      .eq("match_id", id)
      .eq("reviewer_user_id", auth.user.id),
    auth.supabase.from("match_members")
      .select("user_id")
      .eq("match_id", id),
  ]);
  const queryError = match.error ?? policy.error ?? feedback.error ?? members.error;
  if (queryError) return internalError("load match feedback state", queryError.message);
  if (!match.data) return matchingErrorResponse("MATCH_ACCESS_DENIED");
  const deadlineDays = Number(policy.data?.policy_json.feedbackDeadlineDays);
  if (!policy.data || !Number.isInteger(deadlineDays) || deadlineDays < 1 || deadlineDays > 365) {
    return internalError("validate trust and safety policy", "Active feedback policy is missing or invalid");
  }
  const deadline = match.data.completed_at
    ? new Date(new Date(match.data.completed_at).getTime() + deadlineDays * 86_400_000)
    : null;
  const eligible = match.data.status === "COMPLETED" && deadline !== null && deadline.getTime() >= Date.now();
  const targetIds = (members.data ?? [])
    .map((member) => member.user_id)
    .filter((userId) => userId !== auth.user.id);
  const profiles = targetIds.length
    ? await auth.supabase.from("player_profiles").select("user_id, display_name").in("user_id", targetIds)
    : { data: [], error: null };
  if (profiles.error) return internalError("load match feedback recipients", profiles.error.message);
  const names = new Map((profiles.data ?? []).map((profile) => [profile.user_id, profile.display_name]));
  return noStoreJson({
    success: true,
    eligible,
    deadline: deadline?.toISOString() ?? null,
    submittedTargets: (feedback.data ?? []).map((entry) => entry.target_user_id),
    targets: targetIds.map((userId) => ({ userId, displayName: names.get(userId) ?? "ผู้เล่น" })),
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return matchingErrorResponse("ไม่พบ Match", 404);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return noStoreJson({ success: false, error: "Request JSON ไม่ถูกต้อง" }, 400);
  }
  const parsed = feedbackSchema.safeParse(payload);
  if (!parsed.success) {
    return noStoreJson({ success: false, error: parsed.error.issues[0]?.message ?? "ข้อมูล Feedback ไม่ถูกต้อง" }, 400);
  }
  const result = await auth.supabase.rpc("submit_match_feedback", {
    p_match_id: id,
    p_target_user_id: parsed.data.targetUserId,
    p_category: parsed.data.category,
    p_rating: parsed.data.rating ?? null,
    p_comment: parsed.data.comment ?? null,
  });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as { feedbackId: string }) }, 201);
}
