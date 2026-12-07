"use server";

import { revalidatePath } from "next/cache";
import { profileSchema } from "@/lib/validations/profile";
import { createClient } from "@/lib/supabase/server";

export type ProfileActionState = { error?: string; message?: string };

export async function saveProfile(
  _previousState: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  if (process.env.NODE_ENV !== "development") {
    return { error: "การแก้ไขโปรไฟล์ด้วย Development Authentication ใช้ได้เฉพาะ Development" };
  }

  const validated = profileSchema.safeParse({
    mainRole: formData.get("mainRole"),
    secondaryRole: formData.get("secondaryRole"),
    tertiaryRole: formData.get("tertiaryRole") ?? "",
    rankTier: formData.get("rankTier") ?? "",
    kda: formData.get("kda") ?? "",
  });
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? "ข้อมูลโปรไฟล์ไม่ถูกต้อง" };
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "กรุณาเข้าสู่ระบบใหม่ก่อนบันทึกโปรไฟล์" };

  const { data: existingProfile, error: existingProfileError } = await supabase
    .from("player_profiles")
    .select("display_name, region")
    .eq("user_id", user.id)
    .maybeSingle();
  if (existingProfileError) {
    return { error: `โหลดข้อมูลโปรไฟล์ไม่สำเร็จ: ${existingProfileError.message}` };
  }

  const metadataName = user.user_metadata?.display_name;
  const displayName = existingProfile?.display_name
    ?? (typeof metadataName === "string" && metadataName ? metadataName : user.email?.split("@")[0] ?? "Player");
  const { error } = await supabase.rpc("save_player_matching_profile", {
    p_display_name: displayName,
    p_region: existingProfile?.region ?? "AP",
    p_main_role: validated.data.mainRole,
    p_secondary_role: validated.data.secondaryRole || null,
    p_tertiary_role: validated.data.tertiaryRole || null,
    p_rank_tier: validated.data.rankTier,
    p_kda: validated.data.kda,
  });
  if (error?.code === "PGRST202") {
    return {
      error: "ฐานข้อมูลยังไม่พบฟังก์ชันบันทึกโปรไฟล์ กรุณา apply migration 20261207170000_matching_profile_rpc_refresh.sql แล้วลองใหม่",
    };
  }
  if (error) return { error: `บันทึกโปรไฟล์ไม่สำเร็จ: ${error.message}` };

  revalidatePath("/");
  revalidatePath("/party");
  return { message: "บันทึกโปรไฟล์แล้ว" };
}
