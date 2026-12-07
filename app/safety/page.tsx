import { Suspense } from "react";
import { io } from "next/cache";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PlayerSafety } from "@/components/trust-safety/player-safety";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "ความปลอดภัยของผู้เล่น" };

export default function SafetyPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-5xl px-4 py-8" role="status">กำลังตรวจสอบบัญชี...</main>}>
      <SafetyContent />
    </Suspense>
  );
}

async function SafetyContent() {
  await io();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  return <PlayerSafety />;
}
