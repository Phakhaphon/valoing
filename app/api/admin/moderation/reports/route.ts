import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const allowedStatuses = new Set([
  "SUBMITTED", "UNDER_REVIEW", "NEEDS_INFORMATION", "ACTION_TAKEN", "NO_ACTION", "CLOSED",
]);

export async function GET(request: Request) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const status = new URL(request.url).searchParams.get("status");
  if (status && !allowedStatuses.has(status)) {
    return noStoreJson({ success: false, error: "Report status ไม่ถูกต้อง" }, 400);
  }
  const [reports, metrics] = await Promise.all([
    auth.supabase.rpc("get_moderation_report_queue", { p_status: status, p_limit: 100 }),
    auth.supabase.rpc("get_moderation_metrics"),
  ]);
  if (reports.error) return matchingErrorResponse(reports.error.message);
  if (metrics.error) return matchingErrorResponse(metrics.error.message);
  return noStoreJson({ success: true, reports: reports.data, metrics: metrics.data });
}
