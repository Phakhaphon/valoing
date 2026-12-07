import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function getMatchingAuth() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return {
      response: NextResponse.json({ success: false, error: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 }),
    } as const;
  }
  return { supabase, user } as const;
}

export function matchingErrorResponse(message: string, status = 500) {
  const errorMessages: Record<string, [string, number]> = {
    AUTH_REQUIRED: ["กรุณาเข้าสู่ระบบก่อน", 401],
    MATCHING_PROFILE_REQUIRED: ["กรอก Rank, KDA และตำแหน่งที่เล่นให้ครบก่อนเข้าคิว", 409],
    PARTY_MEMBER_PROFILE_REQUIRED: ["สมาชิกทุกคนใน Party ต้องกรอก Rank, KDA และตำแหน่งก่อนเข้าคิว", 409],
    INVALID_RANK_SNAPSHOT: ["Rank ไม่ถูกต้อง กรุณาเลือก Rank จากรายการ", 400],
    INVALID_ROLE_PREFERENCES: ["ตำแหน่งที่เลือกไม่ถูกต้อง", 400],
    INVALID_KDA: ["KDA ต้องเป็นตัวเลขตั้งแต่ 0 ถึง 20", 400],
    IN_PARTY: ["ออกจาก Party ก่อนเข้าคิว Solo", 409],
    ALREADY_QUEUED: ["คุณอยู่ในคิวแล้ว", 409],
    ACTIVE_MATCH: ["คุณยังมี Match ที่กำลังดำเนินการ", 409],
    PARTY_MEMBER_BUSY: ["สมาชิก Party มีคิวหรือ Match ที่กำลังดำเนินการ", 409],
    PARTY_SIZE_INVALID: ["Party ต้องมีสมาชิก 2 ถึง 5 คน", 409],
    PARTY_NOT_QUEUEABLE: ["Party นี้ยังไม่พร้อมเข้าคิว", 409],
    NOT_LEADER: ["เฉพาะหัวหน้า Party เท่านั้นที่ทำรายการนี้ได้", 403],
    PARTY_IN_QUEUE: ["ยกเลิกคิวก่อนแก้ไข Party", 409],
    NOT_QUEUE_OWNER: ["คุณไม่มีสิทธิ์ยกเลิกคิวนี้", 403],
    MATCH_ACCESS_DENIED: ["ไม่พบ Match หรือคุณไม่มีสิทธิ์เข้าถึง", 403],
    MATCH_NOT_ACTIVE: ["Match นี้ไม่เปิดรับการยืนยันอีกต่อไป", 409],
    MATCH_INVITE_UNAVAILABLE: ["Invite ของ Match นี้หมดอายุหรือไม่พร้อมใช้งาน", 410],
    INVITE_RATE_LIMITED: ["เปิดดู Invite บ่อยเกินไป กรุณารอสักครู่", 429],
    INVALID_QUEUE_REQUEST: ["ข้อมูลเข้าคิวไม่ถูกต้อง", 400],
    QUEUE_CONFLICT: ["สมาชิก Party มีคิวหรือ Match อื่นอยู่แล้ว", 409],
    SKILL_RECALCULATION_RATE_LIMITED: ["คำนวณ Skill Score บ่อยเกินไป กรุณารอสักครู่", 429],
    SKILL_SNAPSHOT_REQUIRED: ["บันทึกสถิติที่มีจำนวนแมตช์ก่อนคำนวณ Skill Score", 409],
    MATCHING_CONFIG_UNAVAILABLE: ["Matching Configuration ยังไม่พร้อมใช้งาน", 503],
    COMPATIBILITY_REQUEST_INVALID: ["ข้อมูลตรวจสอบ Compatibility ไม่ถูกต้อง", 400],
    COMPATIBILITY_TEAM_SIZE_INVALID: ["ทีมสำหรับตรวจสอบต้องมีไม่เกิน 5 คน", 400],
    COMPATIBILITY_ACCESS_DENIED: ["คุณไม่มีสิทธิ์ตรวจสอบสมาชิกชุดนี้", 403],
    INVALID_BLOCK_TARGET: ["ไม่สามารถบล็อกผู้เล่นรายนี้ได้", 400],
    INVALID_FEEDBACK: ["ข้อมูล Feedback ไม่ถูกต้อง", 400],
    FEEDBACK_ALREADY_SUBMITTED: ["ส่ง Feedback ให้สมาชิกคนนี้ใน Match นี้แล้ว", 409],
    FEEDBACK_WINDOW_CLOSED: ["หมดเวลาส่ง Feedback สำหรับ Match นี้แล้ว", 409],
    FEEDBACK_RATE_LIMITED: ["ส่ง Feedback ครบจำนวนที่กำหนดแล้ว กรุณาลองใหม่ภายหลัง", 429],
    INVALID_REPORT: ["ข้อมูล Report ไม่ถูกต้อง", 400],
    REPORT_ALREADY_SUBMITTED: ["ส่ง Report ประเภทนี้สำหรับผู้เล่นคนนี้ใน Match นี้แล้ว", 409],
    REPORT_WINDOW_CLOSED: ["ไม่สามารถส่ง Report สำหรับ Match นี้ได้แล้ว", 409],
    REPORT_RATE_LIMITED: ["ส่ง Report ครบจำนวนที่กำหนดแล้ว กรุณาลองใหม่ภายหลัง", 429],
    MODERATOR_REQUIRED: ["ไม่มีสิทธิ์เข้าถึงงาน Moderation", 403],
    ADMIN_REQUIRED: ["ไม่มีสิทธิ์ผู้ดูแลระบบ", 403],
    ACTIVE_SANCTION: ["บัญชีนี้ถูกจำกัดการเข้าคิวในขณะนี้", 403],
    REPORT_NOT_FOUND: ["ไม่พบ Report", 404],
    REPORT_ASSIGNED_TO_OTHER: ["Report นี้อยู่ระหว่างตรวจสอบโดย Moderator คนอื่น", 409],
    REPORT_ALREADY_CLOSED: ["Report นี้ปิดการตรวจสอบแล้ว", 409],
    INVALID_MODERATION_DECISION: ["ข้อมูลผลการตรวจสอบไม่ถูกต้อง", 400],
    INVALID_SANCTION_DURATION: ["ระยะเวลาการดำเนินการไม่ถูกต้อง", 400],
    INVALID_ROLE_ASSIGNMENT: ["ข้อมูลกำหนดสิทธิ์ไม่ถูกต้อง", 400],
    LAST_ADMIN_REQUIRED: ["ต้องเหลือ Admin อย่างน้อยหนึ่งบัญชี", 409],
    APPEAL_WINDOW_CLOSED: ["หมดเวลายื่นอุทธรณ์หรือไม่พบ Sanction", 409],
    INVALID_APPEAL: ["ข้อมูลอุทธรณ์ไม่ถูกต้อง", 400],
    APPEAL_ALREADY_SUBMITTED: ["ยื่นอุทธรณ์สำหรับ Sanction นี้แล้ว", 409],
    INVALID_APPEAL_DECISION: ["ข้อมูลผลอุทธรณ์ไม่ถูกต้อง", 400],
    INVALID_APPEAL_EXPIRATION: ["วันหมดอายุใหม่ไม่ถูกต้อง", 400],
    APPEAL_ALREADY_DECIDED: ["คำอุทธรณ์นี้ได้รับการพิจารณาแล้ว", 409],
    APPEAL_REVIEWER_MUST_DIFFER: ["ผู้พิจารณาอุทธรณ์ต้องไม่ใช่ผู้ตัดสิน Sanction เดิม", 409],
    NOTIFICATION_NOT_FOUND: ["ไม่พบการแจ้งเตือน", 404],
    INVALID_DISPUTE: ["ข้อมูลข้อโต้แย้งไม่ถูกต้อง", 400],
    DISPUTE_ALREADY_SUBMITTED: ["ยื่นข้อโต้แย้งสำหรับ Match นี้แล้ว", 409],
    INVALID_REPORT_STATUS: ["Report status ไม่ถูกต้อง", 400],
    INVALID_APPEAL_STATUS: ["Appeal status ไม่ถูกต้อง", 400],
    CASE_NOT_FOUND: ["ไม่พบ Moderation Case", 404],
    DISPUTE_WINDOW_CLOSED: ["หมดเวลายื่นข้อโต้แย้งหรือ Match ยังไม่เสร็จสิ้น", 409],
  };
  const normalized = message.split("\n")[0]?.trim() ?? message;
  const mapped = errorMessages[normalized];
  if (!mapped && status >= 500) {
    console.error("[matching] Unhandled database error");
    return NextResponse.json(
      { success: false, error: "เกิดข้อผิดพลาดในการประมวลผล กรุณาลองอีกครั้ง" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
  const [userMessage, mappedStatus] = mapped ?? [normalized, status];
  return NextResponse.json(
    { success: false, error: userMessage },
    { status: mappedStatus, headers: { "Cache-Control": "no-store" } },
  );
}

export function internalError(operation: string, message: string) {
  console.error(`[matching] ${operation}: ${message}`);
  return NextResponse.json(
    { success: false, error: "เกิดข้อผิดพลาดในการประมวลผล กรุณาลองอีกครั้ง" },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}

export function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" },
  });
}
