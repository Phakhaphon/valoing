import { Suspense } from "react";
import type { Metadata } from "next";
import { MatchFound } from "@/components/matching/match-found";

export const metadata: Metadata = { title: "Match Found" };

export default function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-5xl px-4 py-8" role="status">กำลังโหลด Match...</main>}>
      <MatchContent params={params} />
    </Suspense>
  );
}

async function MatchContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MatchFound matchId={id} />;
}
