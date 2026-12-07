import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return noStoreJson({ success: false, error: "Case ID ไม่ถูกต้อง" }, 400);
  const caseResult = await auth.supabase.from("moderation_cases")
    .select("report_id")
    .eq("id", id)
    .maybeSingle();
  if (caseResult.error) return internalError("load moderation case for assignment", caseResult.error.message);
  if (!caseResult.data) return matchingErrorResponse("CASE_NOT_FOUND");
  if (!caseResult.data.report_id) return matchingErrorResponse("REPORT_NOT_FOUND");
  const result = await auth.supabase.rpc("claim_moderation_report", { p_report_id: caseResult.data.report_id });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as Record<string, unknown>) });
}
