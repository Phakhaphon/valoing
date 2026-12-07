"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { AuthActionState } from "@/lib/auth/state";

const credentialsSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(8).max(128),
});

function getCredentials(formData: FormData) {
  return credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
}

function developmentOnlyError(): AuthActionState | null {
  if (process.env.NODE_ENV !== "development") {
    return { error: "Development Authentication เปิดใช้ได้เฉพาะโหมด Development" };
  }
  if (!hasSupabaseEnv()) {
    return {
      error:
        "ยังไม่ได้ตั้งค่า Supabase กรุณาคัดลอก .env.example เป็น .env.local แล้วใส่ Project URL และ Publishable Key",
    };
  }
  return null;
}

export async function signIn(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const unavailable = developmentOnlyError();
  if (unavailable) return unavailable;

  const credentials = getCredentials(formData);
  if (!credentials.success) {
    return { error: "กรุณากรอกอีเมลและรหัสผ่านอย่างน้อย 8 ตัวอักษรให้ถูกต้อง" };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(credentials.data);
  if (error) {
    if (error.code === "email_not_confirmed" || error.message === "Email not confirmed") {
      return {
        error: "อีเมลนี้ยังไม่ได้ยืนยัน หรือใช้ลิงก์ยืนยันที่หมดอายุแล้ว กรุณาส่งลิงก์ใหม่",
        showResend: true,
      };
    }
    return { error: error.message };
  }

  redirect("/");
}

export async function signUp(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const unavailable = developmentOnlyError();
  if (unavailable) return unavailable;

  const credentials = getCredentials(formData);
  const displayName = z.string().trim().min(2).max(40).safeParse(formData.get("displayName"));
  if (!credentials.success || !displayName.success) {
    return { error: "กรุณากรอกชื่อแสดงผล อีเมล และรหัสผ่านให้ถูกต้อง (อย่างน้อย 8 ตัวอักษร)" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...credentials.data,
    options: { data: { display_name: displayName.data } },
  });
  if (error) return { error: error.message };
  if (!data.session) {
    return {
      message:
        "สร้างบัญชีแล้ว กรุณาตรวจสอบอีเมลเพื่อยืนยันบัญชี จากนั้นกลับมาเข้าสู่ระบบ",
    };
  }

  redirect("/");
}

export async function resendConfirmation(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const unavailable = developmentOnlyError();
  if (unavailable) return unavailable;

  const email = z.email().max(254).safeParse(formData.get("email"));
  if (!email.success) return { error: "กรุณากรอกอีเมลให้ถูกต้อง" };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: email.data,
  });
  if (error) {
    const isRateLimit =
      error.code === "over_email_send_rate_limit" ||
      error.message.toLowerCase().includes("rate limit");

    if (isRateLimit) {
      return {
        error:
          "Supabase จำกัดการส่งอีเมลชั่วคราว กรุณารอก่อนแล้วค่อยลองอีกครั้ง อย่ากดส่งซ้ำติดกัน หากใช้ผู้ให้บริการอีเมลเริ่มต้น จะจำกัดประมาณ 2 ฉบับต่อชั่วโมงต่อโปรเจกต์",
      };
    }

    return { error: `ส่งอีเมลยืนยันไม่สำเร็จ: ${error.message}` };
  }

  return {
    message:
      "ส่งคำขอแล้ว หากบัญชีนี้ยังไม่ได้ยืนยัน จะได้รับลิงก์ใหม่ทางอีเมล โปรดใช้ลิงก์ล่าสุด",
  };
}

export async function signOut() {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Development Authentication เปิดใช้ได้เฉพาะโหมด Development");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(`ออกจากระบบไม่สำเร็จ: ${error.message}`);

  redirect("/login");
}
