import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const sanctionSchema = z.object({
  caseId: z.string().uuid(),
  sanctionType: z.enum([
    "WARNING", "TEMPORARY_RESTRICTION", "QUEUE_RESTRICTION",
    "TEMPORARY_SUSPENSION", "PERMANENT_SUSPENSION",
  ]),
  reason: z.string().trim().min(10).max(2000),
  durationHours: z.number().int().min(1).max(720).nullable().optional(),
});

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const access = await auth.supabase.rpc("is_trust_moderator");
  if (access.error) return internalError("check moderation sanction access", access.error.message);
  if (!access.data) return matchingErrorResponse("MODERATOR_REQUIRED");
  const result = await auth.supabase.from("user_sanctions")
    .select("id, user_id, case_id, sanction_type, reason_code, starts_at, expires_at, revoked_at, created_by, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (result.error) return internalError("load moderation sanctions", result.error.message);
  return noStoreJson({ success: true, sanctions: result.data });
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
  const parsed = sanctionSchema.safeParse(payload);
  if (!parsed.success) {
    return noStoreJson({ success: false, error: parsed.error.issues[0]?.message ?? "ข้อมูล Sanction ไม่ถูกต้อง" }, 400);
  }
  const caseResult = await auth.supabase.from("moderation_cases")
    .select("report_id")
    .eq("id", parsed.data.caseId)
    .maybeSingle();
  if (caseResult.error) return internalError("load moderation case for sanction", caseResult.error.message);
  if (!caseResult.data) return matchingErrorResponse("CASE_NOT_FOUND");
  if (!caseResult.data.report_id) return matchingErrorResponse("REPORT_NOT_FOUND");
  const result = await auth.supabase.rpc("decide_moderation_report", {
    p_report_id: caseResult.data.report_id,
    p_decision_code: parsed.data.sanctionType,
    p_reason: parsed.data.reason,
    p_duration_hours: parsed.data.durationHours ?? null,
  });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as Record<string, unknown>) }, 201);
}
