"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { cancelFindTeam, findTeam, type FindTeamState } from "@/app/matching/actions";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/classes";

const initialState: FindTeamState = {};

type QueueStatus = {
  success?: boolean;
  error?: string;
  status?: string;
  queueId?: string | null;
  queueType?: string | null;
  matchId?: string | null;
  createdAt?: string | null;
};

export function InlineFindTeam() {
  const router = useRouter();
  const [state, action, pending] = useActionState(findTeam, initialState);
  const [queue, setQueue] = useState<QueueStatus | null>(null);
  const [waitSeconds, setWaitSeconds] = useState(0);
  const shouldPoll = queue?.status === "WAITING" || (state.status === "WAITING" && queue?.status !== "IDLE");

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/queue/me", { cache: "no-store" });
        const body = await response.json() as QueueStatus;
        if (!response.ok || body.success !== true) throw new Error(body.error ?? "โหลดสถานะคิวไม่สำเร็จ");
        if (!active) return;
        setQueue(body);
        if (body.status === "MATCHED" && body.matchId) router.replace(`/matches/${body.matchId}`);
      } catch {
        if (active && shouldPoll) setQueue({ success: false, error: "โหลดสถานะคิวไม่สำเร็จ กรุณาลองรีเฟรชหน้า" });
      }
    };

    void refresh();
    const timer = shouldPoll ? window.setInterval(() => void refresh(), 5000) : undefined;
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [router, shouldPoll]);

  const waiting = queue?.status === "WAITING" || (state.status === "WAITING" && queue?.status !== "IDLE");
  const waitTime = `${Math.floor(waitSeconds / 60).toString().padStart(2, "0")}:${(waitSeconds % 60).toString().padStart(2, "0")}`;

  useEffect(() => {
    if (!waiting || !queue?.createdAt) return;
    const update = () => setWaitSeconds(Math.max(0, Math.floor((Date.now() - new Date(queue.createdAt!).getTime()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [queue?.createdAt, waiting]);

  return (
    <section aria-labelledby="find-team-title" className="mx-auto grid w-full max-w-3xl gap-4 rounded-2xl border border-accent/20 bg-gradient-to-br from-accent-soft/50 via-surface to-surface p-5 shadow-[0_24px_70px_-45px_rgba(255,70,85,0.35)] sm:p-6">
      <div>
        <p className="text-[10px] font-bold tracking-[0.2em] text-accent">SMART MATCHMAKING</p>
        <h2 className="mt-1 text-xl font-bold" id="find-team-title">หาเพื่อนร่วมทีมจาก Rank, KDA และตำแหน่ง</h2>
        <p className="mt-1 text-sm leading-6 text-muted">กด FIND TEAM เพื่อเริ่มจับคู่ได้ทันที โดยไม่ต้องเชื่อม Riot Account</p>
      </div>
      {waiting ? (
        <div className="grid gap-3">
          <Alert tone="info">กำลังค้นหาผู้เล่นให้ครบทีม · {state.queueType ?? queue?.queueType ?? "TEAM"} · รอมาแล้ว {waitTime}</Alert>
          {queue?.error ? <Alert tone="warning">{queue.error}</Alert> : null}
          <form action={cancelFindTeam}>
            <button className={buttonClass("secondary", "border-danger/40 text-danger")} type="submit">
              ยกเลิกคิว
            </button>
          </form>
        </div>
      ) : (
        <form action={action} className="grid gap-3">
          {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
          <button aria-busy={pending} className={buttonClass("primary", "min-h-12 w-full px-8 sm:w-fit")} disabled={pending} type="submit">
            {pending ? "กำลังเริ่มจับคู่" : "FIND TEAM"}
          </button>
        </form>
      )}
    </section>
  );
}
