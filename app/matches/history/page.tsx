import { Suspense } from "react";
import { io } from "next/cache";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MatchHistory } from "@/components/matching/match-history";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "ประวัติการจับคู่" };

export default function MatchHistoryPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-5xl px-4 py-8" role="status">กำลังโหลด Match History...</main>}>
      <MatchHistoryContent />
    </Suspense>
  );
}

async function MatchHistoryContent() {
  await io();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  return <MatchHistory />;
}
