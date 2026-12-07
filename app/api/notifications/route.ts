import { z } from "zod";
import { getMatchingAuth, internalError, matchingErrorResponse, noStoreJson } from "@/lib/matching/api";

const notificationSchema = z.object({ notificationId: z.string().uuid() });

export async function GET() {
  const auth = await getMatchingAuth();
  if ("response" in auth) return auth.response;
  const result = await auth.supabase.from("user_notifications")
    .select("id, type, title, body, reference_type, reference_id, read_at, created_at")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (result.error) return internalError("load notifications", result.error.message);
  return noStoreJson({
    success: true,
    unreadCount: result.data.filter((notification) => notification.read_at === null).length,
    notifications: result.data,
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
  const parsed = notificationSchema.safeParse(payload);
  if (!parsed.success) return noStoreJson({ success: false, error: "Notification ID ไม่ถูกต้อง" }, 400);
  const result = await auth.supabase.rpc("mark_notification_read", {
    p_notification_id: parsed.data.notificationId,
  });
  if (result.error) return matchingErrorResponse(result.error.message);
  return noStoreJson({ success: true });
}
