import { z } from "zod";
import { getMatchingAuth, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const roleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["MODERATOR", "ADMIN"]),
  enabled: z.boolean(),
});

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.rpc("get_my_trust_access");
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, access: result.data });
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
  const parsed = roleSchema.safeParse(payload);
  if (!parsed.success) return noStoreJson({ success: false, error: "ข้อมูล Role ไม่ถูกต้อง" }, 400);
  const result = await auth.supabase.rpc("set_trust_user_role", {
    p_user_id: parsed.data.userId,
    p_role: parsed.data.role,
    p_enabled: parsed.data.enabled,
  });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true, ...(result.data as Record<string, unknown>) });
}
