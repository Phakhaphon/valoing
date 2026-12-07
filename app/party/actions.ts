"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  decryptPartyInvite,
  encryptPartyInvite,
  PartyInviteEncryptionError,
} from "@/lib/party/invite-crypto";

export type PartyActionState = {
  error?: string;
  message?: string;
  invite?: string;
};

const partyIdSchema = z.string().uuid();
const userIdSchema = z.string().uuid();
const codeSchema = z.string().trim().toUpperCase().regex(/^[A-F0-9]{16}$/);
const inviteValueTypeSchema = z.enum(["PARTY_CODE", "INVITE_URL"]);
const gamePartyCodeSchema = z.string().trim().min(4).max(32).regex(/^[A-Za-z0-9_-]+$/);
const inviteSchema = z
  .string()
  .trim()
  .min(3)
  .max(2048)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), "รูปแบบ Riot Invite ไม่ถูกต้อง")
  .refine((value) => {
    if (!/^https?:\/\//i.test(value)) return /^[A-Za-z0-9._~:/?#@!$&'()*+,;=%-]+$/.test(value);
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  }, "กรุณากรอก Invite Code หรือ HTTPS Link ที่ถูกต้อง");

const rolesSchema = z
  .object({
    duelist: z.coerce.number().int().min(0).max(5),
    controller: z.coerce.number().int().min(0).max(5),
    initiator: z.coerce.number().int().min(0).max(5),
    sentinel: z.coerce.number().int().min(0).max(5),
  })
  .refine(
    (roles) => roles.duelist + roles.controller + roles.initiator + roles.sentinel === 5,
    "จำนวน Role รวมกันต้องเท่ากับ 5",
  );

async function getAuthenticatedClient() {
  if (process.env.NODE_ENV !== "development") {
    return { error: "Party Management สำหรับ Development ใช้ได้เฉพาะโหมด Development" } as const;
  }

  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return { error: "กรุณาเข้าสู่ระบบก่อนจัดการ Party" } as const;

  return { client, userId: user.id } as const;
}

function partyErrorMessage(message: string) {
  const messages: Record<string, string> = {
    AUTH_REQUIRED: "กรุณาเข้าสู่ระบบก่อนจัดการ Party",
    ALREADY_IN_PARTY: "คุณอยู่ใน Party อื่นอยู่แล้ว กรุณาออกจาก Party ปัจจุบันก่อน",
    INVALID_CODE: "Web Party Code ไม่ถูกต้อง",
    NOT_FOUND: "ไม่พบ Party จากรหัสนี้",
    PARTY_NOT_FOUND: "ไม่พบ Party นี้",
    PARTY_FULL: "Party นี้มีสมาชิกครบแล้ว",
    PARTY_CLOSED: "Party นี้ไม่เปิดรับสมาชิกแล้ว",
    RATE_LIMITED: "ลองรหัสบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่",
    NOT_A_MEMBER: "คุณไม่ได้เป็นสมาชิก Party นี้แล้ว",
    NOT_LEADER: "เฉพาะหัวหน้า Party เท่านั้นที่ทำรายการนี้ได้",
    CANNOT_KICK_SELF: "หัวหน้า Party ไม่สามารถเตะตัวเองได้",
    INVALID_LEADER_TARGET: "เลือกสมาชิกที่ยังอยู่ใน Party เพื่อโอนตำแหน่ง",
    INVALID_ROLE_TOTAL: "จำนวน Role ต้องเป็นจำนวนเต็ม 0–5 และรวมกันเท่ากับ 5",
    INVALID_INVITE: "กรุณาตรวจสอบรูปแบบ Riot Invite",
    INVALID_SEARCH: "พิมพ์ชื่อผู้เล่นอย่างน้อย 2 ตัวอักษร",
    NOT_PARTY_LEADER: "เฉพาะหัวหน้าทีมที่สร้างคำเชิญได้",
    INVALID_INVITEE: "เลือกผู้เล่นที่ต้องการเชิญให้ถูกต้อง",
    PLAYER_NOT_FOUND: "ไม่พบผู้เล่นนี้",
    PLAYER_ALREADY_IN_PARTY: "ผู้เล่นนี้อยู่ใน Party อื่นแล้ว",
    INVITATION_ALREADY_SENT: "ส่งคำเชิญให้ผู้เล่นนี้แล้ว",
    INVITATION_NOT_FOUND: "คำเชิญนี้หมดอายุหรือไม่มีอยู่แล้ว",
    INVALID_INVITATION_RESPONSE: "เลือกการตอบรับคำเชิญให้ถูกต้อง",
  };

  return messages[message] ?? message;
}

function actionError(error: { message: string; code?: string }) {
  if (error.code === "PGRST202") {
    return { error: "ฟังก์ชัน Party ยังไม่พร้อม กรุณา apply migration ล่าสุดของโปรเจกต์ก่อน" };
  }
  return { error: partyErrorMessage(error.message.split("\n")[0]) };
}

function revalidatePartyPages() {
  revalidatePath("/");
  revalidatePath("/party");
}

export async function createParty(
  _previousState: PartyActionState,
  _formData: FormData,
): Promise<PartyActionState> {
  void _previousState;
  void _formData;

  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;

  const { data, error } = await auth.client.rpc("create_party");
  if (error) return actionError(error);
  if (!data?.id) return { error: "สร้าง Party ไม่สำเร็จ กรุณาลองอีกครั้ง" };

  revalidatePartyPages();
  redirect("/");
}

export async function joinParty(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;

  const parsedCode = codeSchema.safeParse(formData.get("webPartyCode"));
  if (!parsedCode.success) return { error: "Web Party Code ต้องมี 16 ตัวอักษร A–F หรือ 0–9" };

  const { data, error } = await auth.client.rpc("join_party", {
    p_web_party_code: parsedCode.data,
  });
  if (error) return actionError(error);
  if (data?.error) return { error: partyErrorMessage(data.error) };
  if (!data?.id) return { error: "เข้าร่วม Party ไม่สำเร็จ กรุณาลองอีกครั้ง" };

  revalidatePartyPages();
  redirect("/");
}

export async function leaveParty(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const partyId = partyIdSchema.safeParse(formData.get("partyId"));
  if (!partyId.success) return { error: "Party ID ไม่ถูกต้อง" };

  const { error } = await auth.client.rpc("leave_party", { p_party_id: partyId.data });
  if (error) return actionError(error);

  revalidatePartyPages();
  redirect("/");
}

export type PartyPlayerOption = {
  userId: string;
  displayName: string;
  mainRole: string | null;
};

export type PartyPlayerSearchState = {
  query?: string;
  players?: PartyPlayerOption[];
  error?: string;
};

export async function searchPartyPlayers(
  query: string,
  partyId: string,
): Promise<{ players?: PartyPlayerOption[]; error?: string }> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const parsedPartyId = partyIdSchema.safeParse(partyId);
  const parsedQuery = z.string().trim().min(2).max(40).safeParse(query);
  if (!parsedPartyId.success || !parsedQuery.success) {
    return { error: "พิมพ์ชื่อผู้เล่นอย่างน้อย 2 ตัวอักษร" };
  }

  const { data, error } = await auth.client.rpc("search_party_invitable_players", {
    p_party_id: parsedPartyId.data,
    p_query: parsedQuery.data,
  });
  if (error) return actionError(error);
  return {
    players: (data ?? []).map((row: { user_id: string; display_name: string; main_role: string | null }) => ({
      userId: row.user_id,
      displayName: row.display_name,
      mainRole: row.main_role,
    })),
  };
}

export async function searchPartyPlayersAction(
  _previousState: PartyPlayerSearchState,
  formData: FormData,
): Promise<PartyPlayerSearchState> {
  const query = String(formData.get("query") ?? "");
  const partyId = String(formData.get("partyId") ?? "");
  const result = await searchPartyPlayers(query, partyId);
  return { ...result, query };
}

export async function invitePlayerToParty(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const partyId = partyIdSchema.safeParse(formData.get("partyId"));
  const inviteeId = userIdSchema.safeParse(formData.get("inviteeUserId"));
  if (!partyId.success || !inviteeId.success) return { error: "ข้อมูลผู้เล่นไม่ถูกต้อง" };

  const { error } = await auth.client.rpc("invite_player_to_party", {
    p_party_id: partyId.data,
    p_invitee_user_id: inviteeId.data,
  });
  if (error) return actionError(error);
  revalidatePartyPages();
  return { message: "ส่งคำเชิญแล้ว" };
}

export async function respondToPartyInvitation(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const invitationId = z.string().uuid().safeParse(formData.get("invitationId"));
  const response = z.enum(["accept", "decline"]).safeParse(formData.get("response"));
  if (!invitationId.success || !response.success) return { error: "ข้อมูลคำเชิญไม่ถูกต้อง" };

  const { data, error } = await auth.client.rpc("respond_to_party_invitation", {
    p_invitation_id: invitationId.data,
    p_accept: response.data === "accept",
  });
  if (error) return actionError(error);
  revalidatePartyPages();
  if (data?.status === "ACCEPTED") redirect("/");
  return { message: "ปฏิเสธคำเชิญแล้ว" };
}

export async function kickPartyMember(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const partyId = partyIdSchema.safeParse(formData.get("partyId"));
  const targetUserId = partyIdSchema.safeParse(formData.get("targetUserId"));
  if (!partyId.success || !targetUserId.success) return { error: "สมาชิก Party ไม่ถูกต้อง" };

  const { error } = await auth.client.rpc("kick_party_member", {
    p_party_id: partyId.data,
    p_target_user_id: targetUserId.data,
  });
  if (error) return actionError(error);

  revalidatePartyPages();
  return { message: "นำสมาชิกออกจาก Party แล้ว" };
}

export async function transferPartyLeader(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const partyId = partyIdSchema.safeParse(formData.get("partyId"));
  const targetUserId = partyIdSchema.safeParse(formData.get("targetUserId"));
  if (!partyId.success || !targetUserId.success) return { error: "สมาชิก Party ไม่ถูกต้อง" };

  const { error } = await auth.client.rpc("transfer_party_leader", {
    p_party_id: partyId.data,
    p_target_user_id: targetUserId.data,
  });
  if (error) return actionError(error);

  revalidatePartyPages();
  return { message: "โอนตำแหน่งหัวหน้า Party แล้ว" };
}

export async function updatePartyRoles(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const partyId = partyIdSchema.safeParse(formData.get("partyId"));
  const roles = rolesSchema.safeParse({
    duelist: formData.get("duelist"),
    controller: formData.get("controller"),
    initiator: formData.get("initiator"),
    sentinel: formData.get("sentinel"),
  });
  if (!partyId.success) return { error: "Party ID ไม่ถูกต้อง" };
  if (!roles.success) return { error: roles.error.issues[0]?.message ?? "ข้อมูล Role ไม่ถูกต้อง" };

  const { error } = await auth.client.rpc("update_party_role_requirements", {
    p_party_id: partyId.data,
    p_duelist: roles.data.duelist,
    p_controller: roles.data.controller,
    p_initiator: roles.data.initiator,
    p_sentinel: roles.data.sentinel,
  });
  if (error) return actionError(error);

  revalidatePartyPages();
  return { message: "บันทึก Role Composition แล้ว" };
}

export async function savePartyInvite(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const partyId = partyIdSchema.safeParse(formData.get("partyId"));
  const valueType = inviteValueTypeSchema.safeParse(formData.get("valueType"));
  if (!partyId.success) return { error: "Party ID ไม่ถูกต้อง" };
  if (!valueType.success) return { error: "เลือกประเภท Riot Invite ให้ถูกต้อง" };
  const invite = valueType.data === "PARTY_CODE"
    ? gamePartyCodeSchema.safeParse(formData.get("invite"))
    : inviteSchema.safeParse(formData.get("invite"));
  if (!invite.success) return { error: invite.error.issues[0]?.message ?? "รูปแบบ Riot Invite ไม่ถูกต้อง" };

  let encryptedValue: string;
  try {
    encryptedValue = encryptPartyInvite(invite.data);
  } catch (error) {
    if (error instanceof PartyInviteEncryptionError) return { error: error.message };
    throw error;
  }

  const { error } = await auth.client.rpc("set_party_invite", {
    p_party_id: partyId.data,
    p_encrypted_value: encryptedValue,
    p_expires_at: null,
    p_value_type: valueType.data,
  });
  if (error) return actionError(error);

  revalidatePartyPages();
  return { message: "บันทึก Riot Invite แบบเข้ารหัสแล้ว" };
}

export async function clearPartyInvite(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const partyId = partyIdSchema.safeParse(formData.get("partyId"));
  if (!partyId.success) return { error: "Party ID ไม่ถูกต้อง" };

  const { error } = await auth.client.rpc("clear_party_invite", { p_party_id: partyId.data });
  if (error) return actionError(error);

  revalidatePartyPages();
  return { message: "ลบ Riot Invite แล้ว" };
}

export async function readPartyInvite(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const partyId = partyIdSchema.safeParse(formData.get("partyId"));
  if (!partyId.success) return { error: "Party ID ไม่ถูกต้อง" };

  const { data, error } = await auth.client.rpc("get_party_invite", {
    p_party_id: partyId.data,
  });
  if (error) return actionError(error);
  if (!data) return { error: "ยังไม่มี Riot Invite ที่ใช้งานได้" };

  try {
    return { invite: decryptPartyInvite(data) };
  } catch (decryptError) {
    if (decryptError instanceof PartyInviteEncryptionError) {
      return { error: decryptError.message };
    }
    throw decryptError;
  }
}

export async function closeParty(
  _previousState: PartyActionState,
  formData: FormData,
): Promise<PartyActionState> {
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return auth;
  const partyId = partyIdSchema.safeParse(formData.get("partyId"));
  if (!partyId.success) return { error: "Party ID ไม่ถูกต้อง" };

  const { error } = await auth.client.rpc("close_party", { p_party_id: partyId.data });
  if (error) return actionError(error);

  revalidatePartyPages();
  redirect("/");
}
