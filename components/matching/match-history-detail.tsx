"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/classes";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

type MatchDetailData = {
  match: { id: string; match_code: string; status: string; created_at: string; found_at: string; completed_at: string | null; disputed_at: string | null };
  members: Array<{ userId: string; displayName: string; isLeader: boolean; membershipStatus: string; joinedAt: string }>;
  quality: {
    rank_score: number | null;
    skill_score: number | null;
    role_score: number | null;
    total_score: number | null;
    score_confidence: number;
    compatibility_status: string;
  } | null;
  myCompletion: { status: string; confirmed_at: string } | null;
  myDispute: { reason: string; status: string; created_at: string } | null;
};

export function MatchHistoryDetail({ matchId }: { matchId: string }) {
  const [detail, setDetail] = useState<MatchDetailData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch(`/api/matches/${matchId}/history`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as { success?: boolean; error?: string } & MatchDetailData;
        if (!response.ok || !body.success) throw new Error(body.error ?? "โหลดรายละเอียด Match ไม่สำเร็จ");
        if (active) setDetail(body);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "โหลดรายละเอียด Match ไม่สำเร็จ");
      });
    return () => { active = false; };
  }, [matchId]);

  return (
    <>
      <SiteHeader trailing={<Link className={buttonClass("secondary", "min-h-10 px-3")} href="/matches/history">กลับ Match History</Link>} />
      <main className="mx-auto grid w-full max-w-4xl gap-5 px-4 py-8 sm:px-6" id="main">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {detail ? (
          <>
            <header><p className="text-sm font-medium text-accent">MATCH DETAIL</p><h1 className="mt-2 text-3xl font-semibold">{detail.match.match_code}</h1><p className="mt-2 text-sm text-muted">{detail.match.status}</p></header>
            <section className="rounded-xl border border-line bg-surface p-5">
              <h2 className="text-xl font-semibold">สมาชิกทีม</h2>
              <ul className="mt-3 grid gap-2">
                {detail.members.map((member) => (
                  <li className="flex flex-wrap justify-between gap-2 rounded-lg border border-line bg-background p-3" key={member.userId}>
                    <span>{member.displayName}{member.isLeader ? " · TEAM LEADER" : ""}</span><span className="text-sm text-muted">{member.membershipStatus}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="rounded-xl border border-line bg-surface p-5">
              <h2 className="text-xl font-semibold">Match quality</h2>
              {detail.quality ? (
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[["Rank", detail.quality.rank_score], ["KDA", detail.quality.skill_score], ["Role", detail.quality.role_score], ["รวม", detail.quality.total_score]].map(([label, value]) => (
                    <div className="rounded-lg border border-line bg-background p-3" key={String(label)}>
                      <dt className="text-sm text-muted">{String(label)}</dt><dd className="mt-1 font-semibold">{value == null ? "N/A" : `${Number(value).toFixed(1)}/100`}</dd>
                    </div>
                  ))}
                </dl>
              ) : <p className="mt-2 text-sm text-muted">ไม่มีข้อมูล Match quality</p>}
              {detail.quality ? <p className="mt-3 text-sm text-muted">Confidence {Math.round(detail.quality.score_confidence * 100)}% · Competitive {detail.quality.compatibility_status}</p> : null}
            </section>
            <section className="rounded-xl border border-line bg-surface p-5">
              <h2 className="text-xl font-semibold">สถานะของคุณ</h2>
              <p className="mt-2 text-sm">{detail.myCompletion ? `ยืนยัน ${detail.myCompletion.status} · ${new Date(detail.myCompletion.confirmed_at).toLocaleString()}` : "ไม่มีการยืนยันจากบัญชีของคุณ"}</p>
              {detail.myDispute ? <p className="mt-2 text-sm text-muted">ข้อโต้แย้ง: {detail.myDispute.reason}</p> : null}
            </section>
          </>
        ) : !error ? <p className="text-sm text-muted" role="status">กำลังโหลด Match...</p> : null}
        <SiteFooter />
      </main>
    </>
  );
}
