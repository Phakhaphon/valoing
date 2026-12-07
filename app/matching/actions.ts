"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type FindTeamState = {
  error?: string;
  queueId?: string;
  status?: string;
  queueType?: string;
  matchId?: string | null;
  message?: string;
};

const queueStateSchema = z.object({
  status: z.string(),
  queueId: z.string().uuid().optional(),
  queueType: z.string().optional(),
  matchId: z.string().uuid().nullable().optional(),
});

const joinResultSchema = z.object({
  queueId: z.string().uuid(),
  status: z.string(),
  queueType: z.string().optional(),
  matchId: z.string().uuid().nullable().optional(),
});

const queueErrors: Record<string, string> = {
  AUTH_REQUIRED: "กรุณาเข้าสู่ระบบก่อน",
  MATCHING_PROFILE_REQUIRED: "กรอก Rank, KDA และตำแหน่งที่เล่นให้ครบก่อนเริ่มจับคู่",
  PARTY_MEMBER_PROFILE_REQUIRED: "สมาชิกทุกคนใน Party ต้องกรอก Rank, KDA และตำแหน่งก่อนเข้าคิว",
  IN_PARTY: "คุณอยู่ใน Party แล้ว ให้หัวหน้า Party เป็นผู้เริ่มค้นหาทีม",
  ALREADY_QUEUED: "คุณอยู่ในคิวแล้ว",
  ACTIVE_MATCH: "คุณยังมี Match ที่กำลังดำเนินการ",
  PARTY_MEMBER_BUSY: "สมาชิก Party มีคิวหรือ Match ที่กำลังดำเนินการ",
  PARTY_SIZE_INVALID: "Party ต้องมีสมาชิก 2 ถึง 5 คนก่อนเริ่มค้นหา",
  PARTY_NOT_QUEUEABLE: "Party นี้ยังไม่พร้อมเข้าคิว",
  NOT_LEADER: "เฉพาะหัวหน้า Party เท่านั้นที่เริ่มค้นหาทีมได้",
  PARTY_IN_QUEUE: "ยกเลิกคิวก่อนแก้ไข Party",
  QUEUE_CONFLICT: "สมาชิก Party มีคิวหรือ Match อื่นอยู่แล้ว",
  MATCHING_CONFIG_UNAVAILABLE: "Matching Configuration ยังไม่พร้อมใช้งาน",
  INVALID_QUEUE_REQUEST: "ข้อมูลเข้าคิวไม่ถูกต้อง",
};

function getQueueError(message: string) {
  const code = message.split("\n")[0]?.trim() ?? message;
  if (
    code === "PGRST202" ||
    code.includes("get_my_matching_state") ||
    code.includes("join_solo_queue") ||
    code.includes("join_party_queue")
  ) {
    return "ระบบจับคู่ยังไม่พร้อม กรุณา apply migration ของระบบ Matching ก่อน";
  }
  const mapped = queueErrors[code];
  if (mapped) return mapped;
  console.error("[matching] Unhandled queue error");
  return "เริ่มจับคู่ไม่สำเร็จ กรุณาลองอีกครั้ง";
}

export async function findTeam(
  _previousState: FindTeamState,
  _formData: FormData,
): Promise<FindTeamState> {
  void _previousState;
  void _formData;

  if (process.env.NODE_ENV !== "development") {
    return { error: "ระบบจับคู่สำหรับทดสอบยังไม่เปิดใช้งาน" };
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "กรุณาเข้าสู่ระบบก่อนเริ่มจับคู่" };

  const currentState = await supabase.rpc("get_my_matching_state");
  if (currentState.error) return { error: getQueueError(currentState.error.message) };
  const current = queueStateSchema.safeParse(currentState.data);
  if (!current.success) {
    console.error("[matching] get state returned an invalid response");
    return { error: "ตรวจสอบสถานะคิวไม่สำเร็จ กรุณาลองอีกครั้ง" };
  }
  if (current.data.status === "MATCHED" && current.data.matchId) {
    redirect(`/matches/${current.data.matchId}`);
  }
  if (current.data.status === "WAITING" && current.data.queueId) {
    return {
      queueId: current.data.queueId,
      queueType: current.data.queueType,
      status: current.data.status,
      message: "คุณอยู่ในคิวแล้ว",
    };
  }

  const membershipResult = await supabase
    .from("party_members")
    .select("party_id")
    .eq("user_id", user.id)
    .eq("membership_status", "ACTIVE")
    .maybeSingle();
  if (membershipResult.error) {
    console.error("[matching] Could not query Party membership");
    return { error: "ตรวจสอบ Party ไม่สำเร็จ กรุณาลองอีกครั้ง" };
  }

  let result: unknown;
  let queueType: "SOLO" | "PARTY" = "SOLO";
  if (membershipResult.data) {
    queueType = "PARTY";
    const partyId = membershipResult.data.party_id;
    const [partyResult, membersResult] = await Promise.all([
      supabase.from("parties").select("leader_id").eq("id", partyId).maybeSingle(),
      supabase.from("party_members").select("user_id").eq("party_id", partyId).eq("membership_status", "ACTIVE"),
    ]);
    if (partyResult.error || membersResult.error) {
      console.error("[matching] Could not query Party queue members");
      return { error: "ตรวจสอบสมาชิก Party ไม่สำเร็จ กรุณาลองอีกครั้ง" };
    }
    if (partyResult.data?.leader_id !== user.id) {
      return { error: "เฉพาะหัวหน้า Party เท่านั้นที่เริ่มค้นหาทีมได้" };
    }
    if ((membersResult.data ?? []).length < 2) {
      return { error: "เพิ่มสมาชิกอย่างน้อย 1 คนใน Party ก่อนเริ่มค้นหาทีม" };
    }

    const joined = await supabase.rpc("join_party_queue", {
      p_party_id: partyId,
      p_idempotency_key: randomUUID(),
      p_timeout_minutes: 30,
    });
    if (joined.error) return { error: getQueueError(joined.error.message) };
    result = joined.data;
  } else {
    const joined = await supabase.rpc("join_solo_queue", {
      p_idempotency_key: randomUUID(),
      p_encrypted_invite: null,
      p_value_type: null,
      p_timeout_minutes: 30,
    });
    if (joined.error) return { error: getQueueError(joined.error.message) };
    result = joined.data;
  }

  const parsedResult = joinResultSchema.safeParse(result);
  if (!parsedResult.success) {
    console.error("[matching] join queue returned an invalid response");
    return { error: "เริ่มจับคู่ไม่สำเร็จ กรุณาลองอีกครั้ง" };
  }
  if (parsedResult.data.matchId) redirect(`/matches/${parsedResult.data.matchId}`);

  revalidatePath("/");
  return {
    queueId: parsedResult.data.queueId,
    status: parsedResult.data.status,
    queueType: parsedResult.data.queueType ?? queueType,
    message: "กำลังค้นหาผู้เล่นให้ครบทีม",
  };
}

export async function cancelFindTeam(
  _formData: FormData,
): Promise<void> {
  void _formData;
  if (process.env.NODE_ENV !== "development") {
    throw new Error("ระบบจับคู่สำหรับทดสอบยังไม่เปิดใช้งาน");
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("กรุณาเข้าสู่ระบบก่อนยกเลิกคิว");

  const result = await supabase.rpc("cancel_my_queue");
  if (result.error) throw new Error(getQueueError(result.error.message));

  revalidatePath("/");
  redirect("/");
}
