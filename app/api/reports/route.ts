import { z } from "zod";
import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const reportSchema = z.object({
  matchId: z.string().uuid(),
  reportedUserId: z.string().uuid(),
  category: z.enum([
    "HARASSMENT", "HATEFUL_CONDUCT", "CHEATING_SUSPICION", "SABOTAGE",
    "AFK_OR_ABANDONMENT", "INAPPROPRIATE_NAME", "OTHER",
  ]),
  description: z.string().trim().max(2000).nullable().optional(),
});

export async function POST(request: Request) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return noStoreJson({ success: false, error: "Request JSON ไม่ถูกต้อง" }, 400);
  }
  const parsed = reportSchema.safeParse(payload);
  if (!parsed.success) {
    return noStoreJson({ success: false, error: parsed.error.issues[0]?.message ?? "ข้อมูล Report ไม่ถูกต้อง" }, 400);
  }
  const result = await auth.supabase.rpc("submit_player_report", {
    p_match_id: parsed.data.matchId,
    p_reported_user_id: parsed.data.reportedUserId,
    p_category: parsed.data.category,
    p_description: parsed.data.description ?? null,
  });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as { reportId: string; caseId: string; status: string }) }, 201);
}
