import { Suspense } from "react";
import { io } from "next/cache";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ModerationConsole } from "@/components/trust-safety/moderation-console";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Moderation Dashboard" };

export default function ModerationPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-6xl px-4 py-8" role="status">กำลังตรวจสอบสิทธิ์...</main>}>
      <ModerationContent />
    </Suspense>
  );
}

async function ModerationContent() {
  await io();
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { data, error } = await supabase.rpc("get_my_trust_access");
  if (error) throw new Error(`ตรวจสอบสิทธิ์ Moderation ไม่สำเร็จ: ${error.message}`);
  const access = data as { isModerator?: boolean; isAdmin?: boolean };
  if (!access.isModerator) redirect("/");
  return <ModerationConsole isAdmin={Boolean(access.isAdmin)} />;
}
