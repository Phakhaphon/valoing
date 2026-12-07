import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();
const decisionSchema = z.object({
  decisionCode: z.enum([
    "NO_ACTION", "WARNING", "TEMPORARY_RESTRICTION", "QUEUE_RESTRICTION",
    "TEMPORARY_SUSPENSION", "PERMANENT_SUSPENSION",
  ]),
  reason: z.string().trim().min(10).max(2000),
  durationHours: z.number().int().min(1).max(720).nullable().optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return noStoreJson({ success: false, error: "Case ID ไม่ถูกต้อง" }, 400);
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return noStoreJson({ success: false, error: "Request JSON ไม่ถูกต้อง" }, 400);
  }
  const parsed = decisionSchema.safeParse(payload);
  if (!parsed.success) {
    return noStoreJson({ success: false, error: parsed.error.issues[0]?.message ?? "ผลการตรวจสอบไม่ถูกต้อง" }, 400);
  }
  const caseResult = await auth.supabase.from("moderation_cases")
    .select("report_id")
    .eq("id", id)
    .maybeSingle();
  if (caseResult.error) return internalError("load moderation case for decision", caseResult.error.message);
  if (!caseResult.data) return matchingErrorResponse("CASE_NOT_FOUND");
  if (!caseResult.data.report_id) return matchingErrorResponse("REPORT_NOT_FOUND");
  const result = await auth.supabase.rpc("decide_moderation_report", {
    p_report_id: caseResult.data.report_id,
    p_decision_code: parsed.data.decisionCode,
    p_reason: parsed.data.reason,
    p_duration_hours: parsed.data.durationHours ?? null,
  });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as Record<string, unknown>) });
}
