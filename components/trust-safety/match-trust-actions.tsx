"use client";

import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/classes";

type FeedbackTarget = { userId: string; displayName: string };
type FeedbackState = { eligible: boolean; deadline: string | null; submittedTargets: string[]; targets: FeedbackTarget[] };

const feedbackCategories = [
  ["TEAMWORK", "การทำงานเป็นทีม"],
  ["COMMUNICATION", "การสื่อสาร"],
  ["SPORTSMANSHIP", "น้ำใจนักกีฬา"],
  ["RELIABILITY", "ความรับผิดชอบ"],
  ["POSITIVE_EXPERIENCE", "ประสบการณ์ที่ดี"],
] as const;
const reportCategories = [
  ["HARASSMENT", "คุกคาม"],
  ["HATEFUL_CONDUCT", "ถ้อยคำเกลียดชัง"],
  ["CHEATING_SUSPICION", "สงสัยว่าโกง"],
  ["SABOTAGE", "ก่อกวนเกม"],
  ["AFK_OR_ABANDONMENT", "AFK / ออกจากเกม"],
  ["INAPPROPRIATE_NAME", "ชื่อไม่เหมาะสม"],
  ["OTHER", "อื่น ๆ"],
] as const;

async function postJson(url: string, value: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
    cache: "no-store",
  });
  const body = await response.json() as { success?: boolean; error?: string };
  if (!response.ok || !body.success) throw new Error(body.error ?? "ดำเนินการไม่สำเร็จ");
}

export function MatchTrustActions({ matchId, status }: { matchId: string; status: string }) {
  const [state, setState] = useState<FeedbackState | null>(null);
  const [feedbackCategory, setFeedbackCategory] = useState("TEAMWORK");
  const [rating, setRating] = useState("");
  const [comment, setComment] = useState("");
  const [reportTarget, setReportTarget] = useState("");
  const [reportCategory, setReportCategory] = useState("HARASSMENT");
  const [reportDescription, setReportDescription] = useState("");
  const [disputeReason, setDisputeReason] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch(`/api/matches/${matchId}/feedback`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as { success?: boolean; error?: string } & FeedbackState;
        if (!response.ok || !body.success) throw new Error(body.error ?? "โหลด Feedback ไม่สำเร็จ");
        if (active) setState(body);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "โหลดข้อมูลไม่สำเร็จ");
      });
    return () => { active = false; };
  }, [matchId]);

  async function submit(action: () => Promise<void>, successMessage: string) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(successMessage);
      const response = await fetch(`/api/matches/${matchId}/feedback`, { cache: "no-store" });
      const body = await response.json() as { success?: boolean; error?: string } & FeedbackState;
      if (!response.ok || !body.success) throw new Error(body.error ?? "โหลดสถานะ Feedback ไม่สำเร็จ");
      setState(body);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ดำเนินการไม่สำเร็จ");
    } finally {
      setPending(false);
    }
  }

  async function sendFeedback(event: React.FormEvent<HTMLFormElement>, target: FeedbackTarget) {
    event.preventDefault();
    await submit(async () => {
      await postJson(`/api/matches/${matchId}/feedback`, {
        targetUserId: target.userId,
        category: feedbackCategory,
        rating: rating ? Number(rating) : null,
        comment: comment.trim() || null,
      });
    }, "ส่ง Feedback แล้ว");
    setRating("");
    setComment("");
  }

  async function sendReport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = state?.targets.find((entry) => entry.userId === reportTarget);
    if (!target) return;
    await submit(async () => {
      await postJson("/api/reports", {
        matchId,
        reportedUserId: target.userId,
        category: reportCategory,
        description: reportDescription.trim() || null,
      });
    }, "ส่ง Report ให้ทีมดูแลแล้ว");
    setReportDescription("");
  }

  async function sendDispute(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit(async () => {
      await postJson(`/api/matches/${matchId}/dispute`, { reason: disputeReason.trim() });
    }, "ส่งข้อโต้แย้งแล้ว");
    setDisputeReason("");
  }

  async function blockPlayer(target: FeedbackTarget) {
    if (!window.confirm(`Block ${target.displayName}? ระบบจะไม่นำคุณมาจับคู่ด้วยกันในอนาคต`)) return;
    await submit(async () => {
      await postJson("/api/blocks", { userId: target.userId });
    }, "เพิ่มผู้เล่นใน Block List แล้ว");
  }

  const canReport = ["FOUND", "ACTIVE", "COMPLETED", "DISPUTED"].includes(status);
  const activeTargets = state?.targets ?? [];

  return (
    <section className="grid gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6">
      <div>
        <h2 className="text-xl font-semibold">Feedback และความปลอดภัย</h2>
        <p className="mt-1 text-sm leading-6 text-muted">
          Feedback เป็นส่วนตัวและไม่เปลี่ยนข้อมูล Rank/KDA สำหรับจับคู่ · Report ส่งให้ทีมดูแลโดยไม่เปิดเผยผู้รายงานต่อผู้ถูกรายงาน
        </p>
      </div>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      {state?.eligible ? (
        <div className="grid gap-3">
          <p className="text-sm text-muted">
            ส่ง Feedback ได้ถึง {state.deadline ? new Date(state.deadline).toLocaleString() : "—"}
          </p>
          {activeTargets.map((target) => (
            <form className="grid gap-3 rounded-lg border border-line bg-background p-3 sm:grid-cols-2" key={target.userId} onSubmit={(event) => void sendFeedback(event, target)}>
              <p className="font-semibold sm:col-span-2">{target.displayName}</p>
              {state.submittedTargets.includes(target.userId) ? (
                <p className="text-sm text-accent sm:col-span-2">ส่ง Feedback แล้ว</p>
              ) : (
                <>
                  <label className="grid gap-1 text-sm">
                    ประเภท Feedback
                    <select className="min-h-11 rounded-lg border border-line bg-surface px-3" onChange={(event) => setFeedbackCategory(event.target.value)} value={feedbackCategory}>
                      {feedbackCategories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm">
                    คะแนน (ไม่บังคับ)
                    <select className="min-h-11 rounded-lg border border-line bg-surface px-3" onChange={(event) => setRating(event.target.value)} value={rating}>
                      <option value="">ไม่ให้คะแนน</option>
                      {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} / 5</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm sm:col-span-2">
                    ความเห็น (ไม่บังคับ)
                    <textarea className="min-h-20 rounded-lg border border-line bg-surface p-3" maxLength={1000} onChange={(event) => setComment(event.target.value)} value={comment} />
                  </label>
                  <button className={buttonClass("secondary", "sm:col-span-2")} disabled={pending} type="submit">ส่ง Feedback แบบส่วนตัว</button>
                </>
              )}
            </form>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">{status === "COMPLETED" ? "หมดเวลาส่ง Feedback หรือกำลังโหลดสถานะ" : "Feedback จะเปิดหลัง Match เสร็จสมบูรณ์"}</p>
      )}

      {canReport ? (
        <form className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2" onSubmit={(event) => void sendReport(event)}>
          <h3 className="font-semibold sm:col-span-2">รายงานผู้เล่นใน Match</h3>
          <label className="grid gap-1 text-sm">
            ผู้เล่น
            <select className="min-h-11 rounded-lg border border-line bg-background px-3" onChange={(event) => setReportTarget(event.target.value)} required value={reportTarget}>
              <option value="">เลือกผู้เล่น</option>
              {activeTargets.map((target) => <option key={target.userId} value={target.userId}>{target.displayName}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            หมวดหมู่
            <select className="min-h-11 rounded-lg border border-line bg-background px-3" onChange={(event) => setReportCategory(event.target.value)} value={reportCategory}>
              {reportCategories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm sm:col-span-2">
            รายละเอียด (ไม่บังคับ)
            <textarea className="min-h-24 rounded-lg border border-line bg-background p-3" maxLength={2000} onChange={(event) => setReportDescription(event.target.value)} value={reportDescription} />
          </label>
          <button className={buttonClass("secondary", "sm:col-span-2")} disabled={pending || !reportTarget} type="submit">ส่ง Report แบบส่วนตัว</button>
          <p className="text-xs leading-5 text-muted sm:col-span-2">อย่าใส่ข้อมูลลับ รายงานจะผ่านการตรวจสอบก่อนมีการดำเนินการ ผู้ถูกรายงานจะไม่เห็นตัวตนของผู้รายงาน</p>
        </form>
      ) : null}
      {activeTargets.length > 0 ? (
        <div className="grid gap-2 border-t border-line pt-4">
          <h3 className="font-semibold">จัดการผู้เล่น</h3>
          {activeTargets.map((target) => (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-background p-3" key={target.userId}>
              <span className="text-sm font-medium">{target.displayName}</span>
              <button className={buttonClass("secondary", "min-h-9 px-3 text-xs")} disabled={pending} onClick={() => void blockPlayer(target)} type="button">Block</button>
            </div>
          ))}
        </div>
      ) : null}
      {status === "COMPLETED" ? (
        <form className="grid gap-3 border-t border-line pt-4" onSubmit={(event) => void sendDispute(event)}>
          <label className="grid gap-1 text-sm" htmlFor={`dispute-${matchId}`}>
            แจ้งข้อโต้แย้งเกี่ยวกับ Match (เปิดได้ภายในเวลาที่กำหนด)
            <textarea className="min-h-24 rounded-lg border border-line bg-background p-3" id={`dispute-${matchId}`} maxLength={2000} minLength={10} onChange={(event) => setDisputeReason(event.target.value)} required value={disputeReason} />
          </label>
          <button className={buttonClass("secondary")} disabled={pending} type="submit">ส่งข้อโต้แย้ง</button>
        </form>
      ) : null}
    </section>
  );
}
