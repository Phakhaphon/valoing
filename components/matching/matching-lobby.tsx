"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/classes";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

type QueueMember = { userId: string; displayName: string };
type QueueState = {
  status: string;
  queueId?: string;
  queueType?: string;
  partyId?: string;
  memberCount?: number;
  createdAt?: string;
  expiresAt?: string;
  matchId?: string;
  members?: QueueMember[];
};
type PartyInfo = { id: string; status: string; memberCount: number; isLeader: boolean } | null;
type ApiResult = { success?: boolean; error?: string; [key: string]: unknown };
type MatchingPreview = {
  rank: { rank_tier: string; rr: number | null; verification_status: string; freshness: string } | null;
  roles: Array<{ role_id: string; preference_order: number }>;
  kda: { kad_ratio: number; freshness: string } | null;
  needsUpdate: string[];
};

export function MatchingLobby({ party }: { party: PartyInfo }) {
  const router = useRouter();
  const [queue, setQueue] = useState<QueueState>({ status: "LOADING" });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [preview, setPreview] = useState<MatchingPreview | null>(null);

  const refreshQueue = useCallback(async () => {
    const response = await fetch("/api/queue/me", { cache: "no-store" });
    const body = await response.json() as ApiResult & QueueState;
    if (!response.ok || body.success !== true) throw new Error(body.error ?? "โหลดสถานะคิวไม่สำเร็จ");
    setQueue(body);
    if (body.status === "MATCHED" && body.matchId) router.replace(`/matches/${body.matchId}`);
  }, [router]);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const response = await fetch("/api/queue/me", { cache: "no-store" });
        const body = await response.json() as ApiResult & QueueState;
        if (!response.ok || body.success !== true) throw new Error(body.error ?? "โหลดสถานะคิวไม่สำเร็จ");
        if (!active) return;
        setQueue(body);
        if (body.status === "MATCHED" && body.matchId) router.replace(`/matches/${body.matchId}`);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "โหลดสถานะคิวไม่สำเร็จ");
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [router]);

  useEffect(() => {
    let active = true;
    void fetch("/api/matching/preview", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as ApiResult & { success?: boolean } & Partial<MatchingPreview>;
        if (!response.ok || body.success !== true) throw new Error(body.error ?? "โหลดข้อมูล Smart Matching ไม่สำเร็จ");
        if (active) setPreview(body as MatchingPreview);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "โหลดข้อมูล Smart Matching ไม่สำเร็จ");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (queue.status !== "WAITING" || !queue.queueId) return;
    const client = createClient();
    const channel = client
      .channel(`matching-queue:${queue.queueId}`)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "matching_queue",
        filter: `id=eq.${queue.queueId}`,
      }, () => void refreshQueue().catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : "โหลดสถานะคิวไม่สำเร็จ");
      }))
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [queue.queueId, queue.status, refreshQueue]);

  useEffect(() => {
    if (!queue.createdAt || queue.status !== "WAITING") return;
    const update = () => setWaitSeconds(Math.max(0, Math.floor((Date.now() - new Date(queue.createdAt!).getTime()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [queue.createdAt, queue.status]);

  async function sendQueueRequest(payload: object) {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/queue/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, idempotencyKey: crypto.randomUUID() }),
      });
      const body = await response.json() as ApiResult & QueueState;
      if (!response.ok || body.success !== true) throw new Error(body.error ?? "เข้าคิวไม่สำเร็จ");
      await refreshQueue();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "เข้าคิวไม่สำเร็จ");
    } finally {
      setPending(false);
    }
  }

  async function cancelQueue() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/queue/cancel", { method: "POST" });
      const body = await response.json() as ApiResult;
      if (!response.ok || body.success !== true) throw new Error(body.error ?? "ยกเลิกคิวไม่สำเร็จ");
      await refreshQueue();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ยกเลิกคิวไม่สำเร็จ");
    } finally {
      setPending(false);
    }
  }

  const waiting = queue.status === "WAITING";
  const minutes = Math.floor(waitSeconds / 60).toString().padStart(2, "0");
  const seconds = (waitSeconds % 60).toString().padStart(2, "0");

  return (
    <>
      <SiteHeader />

      <main className="mx-auto grid w-full max-w-6xl gap-5 px-4 pt-24 py-7 sm:px-6 sm:py-10" id="main">
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-surface via-surface to-[#1b1017] p-5 shadow-[0_30px_90px_-50px_rgba(255,70,85,0.3)] sm:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-32 size-80 rounded-full bg-accent/10 blur-3xl" />
          <div className="relative max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent-soft/50 px-3 py-1 text-[10px] font-bold tracking-[0.2em] text-accent">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" /> SMART MATCHMAKING
            </p>
            <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">ค้นหาเกมที่ใช่<span className="text-accent">.</span></h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted sm:text-base">
              รวม Solo และ Party เป็นทีม 5 คนจาก Rank, KDA และตำแหน่งที่เล่น โดยไม่ต้องเชื่อม Riot Account
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-muted">5-STACK READY</span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-muted">ROLE-AWARE</span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-muted">FAIR QUEUE</span>
            </div>
          </div>
        </div>

        <Alert tone="info">Rank, KDA และตำแหน่งเป็นข้อมูลที่ผู้เล่นกรอกเอง · Riot Sign On เตรียมรองรับในอนาคต</Alert>
        {preview ? (
          <section aria-labelledby="matching-readiness-title" className="grid gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-surface to-background/80 p-5 sm:p-6">
            <div>
              <h2 className="text-xl font-semibold" id="matching-readiness-title">ข้อมูลที่ใช้ในการจับคู่</h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                ระบบประเมินความใกล้เคียงจาก Rank และ KDA พร้อมจัดตำแหน่งให้ทีม ข้อมูลยังไม่ผ่านการยืนยันจาก Riot
              </p>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-white/[0.08] bg-background/70 p-3">
                <dt className="text-sm text-muted">Rank</dt>
                <dd className="mt-1 font-semibold">
                  {preview.rank ? preview.rank.rank_tier : "ยังไม่มี"}
                </dd>
                <dd className="mt-1 text-xs text-muted">
                  {preview.rank ? `${preview.rank.verification_status} · ${preview.rank.freshness}` : "กรอกเองได้ในโปรไฟล์"}
                </dd>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-background/70 p-3">
                <dt className="text-sm text-muted">ตำแหน่ง</dt>
                <dd className="mt-1 font-semibold">
                  {preview.roles.length
                    ? preview.roles.map((role) => role.role_id).join(" · ")
                    : "ยังไม่มี"}
                </dd>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-background/70 p-3">
                <dt className="text-sm text-muted">KDA ที่กรอกเอง</dt>
                <dd className="mt-1 font-semibold">{preview.kda ? Number(preview.kda.kad_ratio).toFixed(2) : "ยังไม่มี"}</dd>
                <dd className="mt-1 text-xs text-muted">{preview.kda?.freshness ?? "กรอกได้ในหน้าโปรไฟล์"}</dd>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-background/70 p-3">
                <dt className="text-sm text-muted">Riot Sign On</dt>
                <dd className="mt-1 font-semibold">ไม่บังคับใน MVP</dd>
                <dd className="mt-1 text-xs text-muted">เตรียมเชื่อมต่อเพิ่มเติมในอนาคต</dd>
              </div>
            </dl>
            {preview.needsUpdate.length ? (
              <p className="text-sm text-muted">ข้อมูลที่อาจอัปเดตได้: {preview.needsUpdate.join(", ")}</p>
            ) : null}
          </section>
        ) : null}
        {preview && (
          !preview.rank || preview.rank.freshness !== "FRESH" ||
          !preview.kda || preview.kda.freshness !== "FRESH" ||
          preview.roles.length < 1
        ) ? (
          <Alert tone="warning">
            กรอก Rank, KDA และตำแหน่งที่เล่นให้ครบก่อนเริ่มจับคู่{" "}
            <Link className="font-semibold underline" href="/">ไปตั้งค่าโปรไฟล์</Link>
          </Alert>
        ) : null}
        {error ? <Alert tone="danger">{error}</Alert> : null}

        {queue.status === "LOADING" ? (
          <p className="text-sm text-muted" role="status">กำลังตรวจสอบคิวปัจจุบัน</p>
        ) : waiting ? (
          <section aria-labelledby="queue-waiting-title" className="grid gap-5 rounded-2xl border border-accent/25 bg-gradient-to-br from-accent-soft/40 via-surface to-surface p-5 shadow-[0_20px_70px_-45px_rgba(255,70,85,0.45)] sm:p-7">
            <div>
              <p className="text-sm font-medium text-accent">QUEUE {queue.queueType}</p>
              <h2 className="mt-1 text-2xl font-semibold" id="queue-waiting-title">กำลังค้นหาผู้เล่นให้ครบทีม</h2>
              <p className="mt-2 text-sm text-muted">รอมาแล้ว {minutes}:{seconds} · ทีมนี้ต้องมีทั้งหมด 5 คน</p>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {(queue.members ?? []).map((member) => (
                <li className="rounded-xl border border-white/[0.08] bg-background/70 p-3" key={member.userId}>
                  <p className="font-semibold">{member.displayName}</p>
                </li>
              ))}
            </ul>
            <button className={buttonClass("secondary", "w-full border-danger/40 text-danger sm:w-auto")} disabled={pending} onClick={() => void cancelQueue()} type="button">
              {pending ? "กำลังยกเลิก" : "ยกเลิกคิว"}
            </button>
          </section>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="grid content-start gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-surface to-background/80 p-5 sm:p-6">
              <div>
                <p className="text-[10px] font-bold tracking-[0.18em] text-accent">01 · SOLO</p>
                <h2 className="mt-1 text-xl font-bold">ค้นหาทีม Solo</h2>
                <p className="mt-1 text-sm leading-6 text-muted">ระบบจะจับคู่คุณกับผู้เล่นที่มี Rank, KDA และตำแหน่งใกล้เคียง</p>
              </div>
              <button
                className={buttonClass("primary")}
                disabled={!preview?.rank || preview.rank.freshness !== "FRESH" || !preview.kda || preview.kda.freshness !== "FRESH" || preview.roles.length < 1 || pending || queue.status === "LOADING" || Boolean(party)}
                onClick={() => void sendQueueRequest({ queueType: "SOLO" })}
                type="button"
              >
                {pending ? "กำลังเข้าคิว" : "FIND TEAM"}
              </button>
              {party ? <p className="text-xs text-muted">ออกจาก Party ก่อนเข้าคิว Solo</p> : null}
            </section>

            <section className="grid content-start gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-surface to-background/80 p-5 sm:p-6">
              <div>
                <p className="text-[10px] font-bold tracking-[0.18em] text-accent">02 · PARTY</p>
                <h2 className="mt-1 text-xl font-bold">เข้าคิว Party</h2>
                <p className="mt-1 text-sm leading-6 text-muted">จับคู่ทั้ง Party โดยไม่ต้องกรอก Riot Invite</p>
              </div>
              {party ? (
                <>
                  <dl className="grid gap-3 text-sm">
                    <div><dt className="text-muted">สมาชิก</dt><dd className="mt-1 font-semibold">{party.memberCount}/5</dd></div>
                    <div><dt className="text-muted">สถานะ</dt><dd className="mt-1 font-semibold">{party.status}</dd></div>
                  </dl>
                  {!party.isLeader ? <Alert tone="info">เฉพาะหัวหน้า Party เท่านั้นที่ส่ง Party เข้าคิวได้</Alert> : null}
                  <button
                    className={buttonClass("primary")}
                    disabled={!party.isLeader || party.memberCount < 2 || party.memberCount > 5 || pending || queue.status === "LOADING"}
                    onClick={() => void sendQueueRequest({ queueType: "PARTY", partyId: party.id })}
                    type="button"
                  >
                    {pending ? "กำลังเข้าคิว" : "เริ่มค้นหาทีม Party"}
                  </button>
                </>
              ) : (
                <p className="text-sm leading-6 text-muted">ยังไม่ได้เข้าร่วม Party. <Link className="font-semibold underline" href="/">ไปที่ Party Center</Link></p>
              )}
            </section>
          </div>
        )}
        <SiteFooter />
      </main>
    </>
  );
}
