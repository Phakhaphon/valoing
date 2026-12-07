"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/classes";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { MatchTrustActions } from "@/components/trust-safety/match-trust-actions";

type TeamMember = { userId: string; displayName: string; isLeader: boolean };
type MatchInfo = { id: string; match_code: string; status: string; team_leader_user_id: string; expires_at: string };
type MatchQuality = {
  rank_score: number | null;
  skill_score: number | null;
  role_score: number | null;
  total_score: number | null;
  score_confidence: number;
  role_relaxation_stage: string;
  compatibility_status: string;
  explanation_json: {
    summary?: string;
    components?: Record<string, { score: number | null; label: string }>;
    missingComponents?: string[];
  };
  input_snapshot_json: { roleComposition?: Record<string, number> };
};
type ApiResponse = { success?: boolean; error?: string; match?: MatchInfo; members?: TeamMember[]; quality?: MatchQuality | null };

function CopyButton({ value, label }: { value: string; label: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("คัดลอกแล้ว");
    } catch {
      setMessage("คัดลอกไม่สำเร็จ");
    }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button className={buttonClass("secondary", "min-h-9 px-3 text-xs")} onClick={() => void copy()} type="button">{label}</button>
      <span aria-live="polite" className="text-xs text-muted">{message}</span>
    </span>
  );
}

export function MatchFound({ matchId }: { matchId: string }) {
  const [match, setMatch] = useState<MatchInfo | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [quality, setQuality] = useState<MatchQuality | null>(null);
  const [qualityLoaded, setQualityLoaded] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const refresh = useCallback(async () => {
    const [matchResponse, teamResponse] = await Promise.all([
      fetch(`/api/matches/${matchId}`, { cache: "no-store" }),
      fetch(`/api/matches/${matchId}/team`, { cache: "no-store" }),
    ]);
    const matchBody = await matchResponse.json() as ApiResponse;
    const teamBody = await teamResponse.json() as ApiResponse;
    if (!matchResponse.ok || !teamResponse.ok || !matchBody.success || !teamBody.success || !matchBody.match) {
      throw new Error(matchBody.error ?? teamBody.error ?? "โหลดข้อมูล Match ไม่สำเร็จ");
    }
    setMatch(matchBody.match);
    setMembers(teamBody.members ?? []);
  }, [matchId]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        await refresh();
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "โหลดข้อมูล Match ไม่สำเร็จ");
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 10000);
    const client = createClient();
    const channel = client
      .channel(`match:${matchId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "matches", filter: `id=eq.${matchId}` }, () => void load())
      .subscribe();
    return () => {
      active = false;
      window.clearInterval(timer);
      void client.removeChannel(channel);
    };
  }, [matchId, refresh]);

  useEffect(() => {
    let active = true;
    void fetch(`/api/matches/${matchId}/quality`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as ApiResponse;
        if (!response.ok || !body.success) throw new Error(body.error ?? "โหลดคำอธิบาย Match ไม่สำเร็จ");
        if (active) {
          setQuality(body.quality ?? null);
          setQualityLoaded(true);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : "โหลดคำอธิบาย Match ไม่สำเร็จ");
          setQualityLoaded(true);
        }
      });
    return () => { active = false; };
  }, [matchId]);

  async function postAction(action: "complete" | "leave") {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/matches/${matchId}/${action}`, { method: "POST" });
      const body = await response.json() as ApiResponse & { votes?: number; required?: number };
      if (!response.ok || !body.success) throw new Error(body.error ?? "ดำเนินการไม่สำเร็จ");
      setMessage(action === "complete" ? `ยืนยันแล้ว (${body.votes}/${body.required})` : "ออกจาก Match แล้ว");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ดำเนินการไม่สำเร็จ");
    } finally {
      setPending(false);
    }
  }

  const copyAll = members.map((member, index) =>
    `${index + 1}. ${member.displayName}${member.isLeader ? " (TEAM LEADER)" : ""}`,
  ).join("\n");

  return (
    <>
      <SiteHeader trailing={<Link className={buttonClass("secondary", "min-h-10 px-3")} href="/">กลับ Party Center</Link>} />
      <main className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-8 sm:px-6" id="main">
        <div className="relative isolate overflow-hidden rounded-3xl border border-accent/20 bg-gradient-to-br from-accent-soft/50 via-surface to-surface p-6 sm:p-8">
          <div aria-hidden="true" className="absolute -right-14 -top-24 size-64 rounded-full bg-accent/10 blur-3xl" />
          <div className="relative">
            <p className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-accent"><span aria-hidden="true" className="size-1.5 rounded-full bg-success" /> MATCH FOUND</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">ทีมของคุณพร้อมแล้ว</h1>
            <p className="mt-2 text-sm text-muted">แนะนำตัว วางแผน และเข้าเกมไปด้วยกัน</p>
          </div>
        </div>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {message ? <Alert tone="success">{message}</Alert> : null}
        {match ? (
          <>
            <section className="grid gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-surface to-background/80 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-muted">Match Code</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tracking-widest">{match.match_code}</p>
                </div>
                <p className="rounded-full border border-line px-3 py-1 text-sm font-semibold">{match.status}</p>
              </div>
              <div>
                <h2 className="text-xl font-semibold">สมาชิกทีม ({members.length}/5)</h2>
                <ol className="mt-3 grid gap-2">
                  {members.map((member, index) => (
                    <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-background/70 p-3" key={member.userId}>
                      <div>
                        <p className="font-semibold">{index + 1}. {member.displayName}{member.isLeader ? " · TEAM LEADER" : ""}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <CopyButton label="คัดลอกข้อมูลทีม" value={copyAll} />
            </section>
            <section aria-labelledby="match-quality-title" className="grid gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-surface to-background/80 p-5 sm:p-6">
              <div>
                <h2 className="text-xl font-semibold" id="match-quality-title">เหตุผลการจัดทีม</h2>
                <p className="mt-1 text-sm leading-6 text-muted">
                  คะแนนเป็นเพียงค่าประเมินการจับคู่ ไม่ใช่การรับประกันผลเกมหรือสถานะ Riot Competitive
                </p>
              </div>
              {quality ? (
                <>
                  <p className="text-sm leading-6">{quality.explanation_json.summary ?? "ระบบจัดทีมจากข้อมูลที่มีในขณะจับคู่"}</p>
                  <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      ["Rank similarity", quality.rank_score],
                      ["KDA similarity", quality.skill_score],
                      ["Role fit", quality.role_score],
                      ["คะแนนรวม", quality.total_score],
                    ].map(([label, value]) => (
                      <div className="rounded-xl border border-white/[0.08] bg-background/70 p-3" key={String(label)}>
                        <dt className="text-sm text-muted">{String(label)}</dt>
                        <dd className="mt-1 font-semibold">{value == null ? "ไม่มีข้อมูลเพียงพอ" : `${Number(value).toFixed(1)}/100`}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-sm text-muted">
                    Confidence {Math.round(quality.score_confidence * 100)}% · Role relaxation {quality.role_relaxation_stage} · Competitive {quality.compatibility_status}
                  </p>
                  {quality.explanation_json.missingComponents?.length ? (
                    <p className="text-sm text-muted">
                      ไม่มีข้อมูลเพียงพอสำหรับ: {quality.explanation_json.missingComponents.join(", ")}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-muted" role="status">
                  {qualityLoaded ? "ไม่มีคำอธิบายการจับคู่สำหรับ Match นี้" : "กำลังโหลดคำอธิบายการจับคู่"}
                </p>
              )}
            </section>
            <Alert tone="info">
              ตอนนี้ Match จัดทีมใน FindFive เท่านั้น ใช้ Match Code นัดเพื่อนเข้าห้องเกมได้ โดยไม่ต้องกรอก Riot Invite
            </Alert>
            <div className="flex flex-wrap gap-3">
              <button className={buttonClass("secondary")} disabled={pending} onClick={() => void postAction("complete")} type="button">ยืนยันว่าเล่นเสร็จแล้ว</button>
              <button className={buttonClass("secondary", "border-danger/40 text-danger")} disabled={pending} onClick={() => void postAction("leave")} type="button">ออกจาก Match</button>
            </div>
            <MatchTrustActions matchId={matchId} status={match.status} />
          </>
        ) : <p className="text-sm text-muted" role="status">กำลังโหลดข้อมูลทีม...</p>}
        <SiteFooter />
      </main>
    </>
  );
}
