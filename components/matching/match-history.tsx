"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/classes";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

type HistoryMatch = {
  id: string;
  match_code: string;
  status: string;
  created_at: string;
  found_at: string;
  completed_at: string | null;
  disputed_at: string | null;
  members: Array<{ userId: string; displayName: string; isLeader: boolean }>;
  quality: { total_score: number | null; compatibility_status: string } | null;
};

export function MatchHistory() {
  const [history, setHistory] = useState<HistoryMatch[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/matches/history", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as { success?: boolean; error?: string; history?: HistoryMatch[] };
        if (!response.ok || !body.success) throw new Error(body.error ?? "โหลด Match History ไม่สำเร็จ");
        if (active) setHistory(body.history ?? []);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "โหลด Match History ไม่สำเร็จ");
      });
    return () => { active = false; };
  }, []);

  return (
    <>
      <SiteHeader trailing={<Link className={buttonClass("secondary", "min-h-10 px-3")} href="/">กลับ Party Center</Link>} />
      <main className="mx-auto grid w-full max-w-5xl gap-5 px-4 py-8 sm:px-6" id="main">
        <header><p className="text-sm font-medium text-accent">MATCH HISTORY</p><h1 className="mt-2 text-3xl font-semibold">ประวัติการจับคู่</h1></header>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <ul className="grid gap-3">
          {history.map((match) => (
            <li className="rounded-xl border border-line bg-surface p-4" key={match.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-lg font-semibold">{match.match_code}</p>
                  <p className="mt-1 text-sm text-muted">{match.status} · {new Date(match.found_at).toLocaleString()}</p>
                </div>
                <Link className={buttonClass("secondary", "min-h-9 px-3 text-xs")} href={`/matches/history/${match.id}`}>ดูรายละเอียด</Link>
              </div>
              <p className="mt-3 text-sm">{match.members.map((member) => `${member.displayName}${member.isLeader ? " (Leader)" : ""}`).join(" · ")}</p>
              <p className="mt-2 text-xs text-muted">
                {match.completed_at ? `เสร็จ ${new Date(match.completed_at).toLocaleString()}` : ""}
                {match.disputed_at ? ` · มีข้อโต้แย้ง ${new Date(match.disputed_at).toLocaleString()}` : ""}
                {match.quality?.total_score != null ? ` · Match quality ${Number(match.quality.total_score).toFixed(1)}/100` : ""}
              </p>
            </li>
          ))}
          {history.length === 0 && !error ? <li className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">ยังไม่มี Match History</li> : null}
        </ul>
        <SiteFooter />
      </main>
    </>
  );
}
