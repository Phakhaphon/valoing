import { z } from "zod";
import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const idSchema = z.string().uuid();

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return matchingErrorResponse("ไม่พบ Match", 404);
  const result = await auth.supabase.rpc("vote_match_completed", { p_match_id: id });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as { votes: number; required: number }) });
}
