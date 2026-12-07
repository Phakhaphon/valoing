import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return noStoreJson({ success: false, error: "Case ID ไม่ถูกต้อง" }, 400);
  const caseResult = await auth.supabase.from("moderation_cases")
    .select("id, report_id, target_user_id, status, assigned_moderator_id, decision_code, decision_reason, decided_at, created_at, updated_at")
    .eq("id", id)
    .maybeSingle();
  if (caseResult.error) return internalError("load moderation case", caseResult.error.message);
  if (!caseResult.data) return matchingErrorResponse("CASE_NOT_FOUND");
  const reportResult = caseResult.data.report_id
    ? await auth.supabase.from("player_reports")
      .select("id, match_id, reporter_user_id, reported_user_id, category, description, status, priority, submitted_at, closed_at")
      .eq("id", caseResult.data.report_id)
      .maybeSingle()
    : { data: null, error: null };
  if (reportResult.error) return internalError("load moderation case report", reportResult.error.message);
  return noStoreJson({ success: true, case: caseResult.data, report: reportResult.data });
}
