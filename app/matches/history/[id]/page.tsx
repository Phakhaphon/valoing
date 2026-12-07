import { Suspense } from "react";
import { io } from "next/cache";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MatchHistoryDetail } from "@/components/matching/match-history-detail";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "รายละเอียด Match" };

export default function MatchHistoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-4xl px-4 py-8" role="status">กำลังโหลดรายละเอียด Match...</main>}>
      <MatchHistoryDetailContent params={params} />
    </Suspense>
  );
}

async function MatchHistoryDetailContent({ params }: { params: Promise<{ id: string }> }) {
  await io();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  const { id } = await params;
  return <MatchHistoryDetail matchId={id} />;
}
