"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/classes";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

type Reputation = {
  reputationScore: number | null;
  completedMatches: number;
  participationRate: number | null;
  positiveFeedbackRate: number | null;
  confirmedConductActions: number;
  confidence: number;
  modelVersion: string;
};
type Block = { userId: string; displayName: string; createdAt: string };
type Sanction = {
  id: string;
  sanction_type: string;
  reason_code: string;
  starts_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
};
type Appeal = {
  id: string;
  sanction_id: string;
  reason: string;
  status: string;
  decision_reason: string | null;
  created_at: string;
  decided_at: string | null;
};
type Report = {
  id: string;
  reported_user_id: string;
  category: string;
  description: string | null;
  status: string;
  submitted_at: string;
  closed_at: string | null;
};
type Feedback = {
  id: string;
  match_id: string;
  target_user_id: string;
  category: string;
  rating: number | null;
  comment: string | null;
  created_at: string;
};
type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const body = await response.json() as T & { error?: string; success?: boolean };
  if (!response.ok || body.success === false) throw new Error(body.error ?? "ดำเนินการไม่สำเร็จ");
  return body;
}

export function PlayerSafety() {
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [sanctions, setSanctions] = useState<Sanction[]>([]);
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [reputation, setReputation] = useState<Reputation | null>(null);
  const [blockUserId, setBlockUserId] = useState("");
  const [appealSanctionId, setAppealSanctionId] = useState("");
  const [appealReason, setAppealReason] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const refresh = useCallback(async () => {
    const [blockResult, sanctionResult, appealResult, reportResult, feedbackResult, notificationResult, reputationResult] = await Promise.all([
      requestJson<{ blocks: Block[] }>("/api/blocks"),
      requestJson<{ sanctions: Sanction[] }>("/api/profile/sanctions"),
      requestJson<{ appeals: Appeal[] }>("/api/appeals/me"),
      requestJson<{ reports: Report[] }>("/api/reports/me"),
      requestJson<{ feedback: Feedback[] }>("/api/profile/feedback"),
      requestJson<{ notifications: Notification[] }>("/api/notifications"),
      requestJson<{ reputation: Reputation }>("/api/profile/reputation"),
    ]);
    setBlocks(Array.isArray(blockResult.blocks) ? blockResult.blocks : []);
    setSanctions(sanctionResult.sanctions);
    setAppeals(appealResult.appeals);
    setReports(reportResult.reports);
    setFeedback(feedbackResult.feedback);
    setNotifications(notificationResult.notifications);
    setReputation(reputationResult.reputation);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        await refresh();
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "โหลดข้อมูลไม่สำเร็จ");
      }
    }
    void load();
    return () => { active = false; };
  }, [refresh]);

  async function runAction(action: () => Promise<void>, successMessage: string) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      await action();
      await refresh();
      setMessage(successMessage);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ดำเนินการไม่สำเร็จ");
    } finally {
      setPending(false);
    }
  }

  async function addBlock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async () => {
      await requestJson("/api/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: blockUserId.trim() }),
      });
      setBlockUserId("");
    }, "เพิ่มผู้เล่นใน Block List แล้ว");
  }

  async function removeBlock(userId: string) {
    await runAction(async () => {
      await requestJson(`/api/blocks/${userId}`, { method: "DELETE" });
    }, "นำผู้เล่นออกจาก Block List แล้ว");
  }

  async function submitAppeal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async () => {
      await requestJson("/api/appeals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sanctionId: appealSanctionId, reason: appealReason }),
      });
      setAppealSanctionId("");
      setAppealReason("");
    }, "ส่งคำอุทธรณ์แล้ว");
  }

  async function markRead(notificationId: string) {
    await runAction(async () => {
      await requestJson("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      });
    }, "ทำเครื่องหมายว่าอ่านแล้ว");
  }

  const eligibleSanctions = sanctions.filter((sanction) =>
    !sanction.revoked_at && !appeals.some((appeal) => appeal.sanction_id === sanction.id),
  );
  const percent = (value: number | null) => value === null ? "ยังไม่มีข้อมูล" : `${Math.round(value * 100)}%`;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-8 sm:px-6" id="main">
        <header>
          <p className="text-sm font-medium text-accent">PLAYER SAFETY</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">ความปลอดภัยและชื่อเสียง</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            Feedback, Report และ Block เป็นข้อมูลส่วนตัว รายงานที่ส่งยังไม่ถือเป็นการยืนยันความผิดและไม่ลดคะแนน Reputation โดยอัตโนมัติ
          </p>
        </header>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {message ? <Alert tone="success">{message}</Alert> : null}

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xl font-semibold">Reputation Summary</h2>
          {reputation ? (
            <>
              <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div><dt className="text-sm text-muted">Match ที่เสร็จแล้ว</dt><dd className="mt-1 font-semibold">{reputation.completedMatches}</dd></div>
                <div><dt className="text-sm text-muted">การยืนยันเข้าร่วม</dt><dd className="mt-1 font-semibold">{percent(reputation.participationRate)}</dd></div>
                <div><dt className="text-sm text-muted">Feedback เชิงบวก</dt><dd className="mt-1 font-semibold">{percent(reputation.positiveFeedbackRate)}</dd></div>
                <div><dt className="text-sm text-muted">ความเชื่อมั่นของข้อมูล</dt><dd className="mt-1 font-semibold">{percent(reputation.confidence)}</dd></div>
              </dl>
              <p className="mt-3 text-xs text-muted">
                Model {reputation.modelVersion} · คะแนนรวม {reputation.reputationScore ?? "ยังไม่แสดง"} · Conduct actions ที่ยืนยันแล้ว {reputation.confirmedConductActions}
              </p>
            </>
          ) : <p className="mt-3 text-sm text-muted" role="status">กำลังโหลด Reputation</p>}
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xl font-semibold">Block List</h2>
          <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={(event) => void addBlock(event)}>
            <label className="sr-only" htmlFor="block-user-id">User ID ที่ต้องการ Block</label>
            <input
              autoComplete="off"
              className="min-h-11 flex-1 rounded-lg border border-line bg-background px-3 text-sm"
              id="block-user-id"
              onChange={(event) => setBlockUserId(event.target.value)}
              placeholder="User ID ของผู้เล่น"
              value={blockUserId}
            />
            <button className={buttonClass("secondary")} disabled={pending || !blockUserId.trim()} type="submit">Block ผู้เล่น</button>
          </form>
          <ul className="mt-4 grid gap-2">
            {blocks.map((block) => (
              <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-background p-3" key={block.userId}>
                <div><p className="font-semibold">{block.displayName}</p><p className="text-xs text-muted">{block.userId}</p></div>
                <button className={buttonClass("secondary", "min-h-9 px-3 text-xs")} disabled={pending} onClick={() => void removeBlock(block.userId)} type="button">Unblock</button>
              </li>
            ))}
            {blocks.length === 0 ? <li className="text-sm text-muted">ยังไม่มีผู้เล่นใน Block List</li> : null}
          </ul>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xl font-semibold">Sanctions และ Appeals</h2>
          <ul className="mt-4 grid gap-3">
            {sanctions.map((sanction) => (
              <li className="rounded-lg border border-line bg-background p-3" key={sanction.id}>
                <p className="font-semibold">{sanction.sanction_type.replaceAll("_", " ")} · {sanction.reason_code}</p>
                <p className="mt-1 text-sm text-muted">เริ่ม {new Date(sanction.starts_at).toLocaleString()} · หมดอายุ {sanction.expires_at ? new Date(sanction.expires_at).toLocaleString() : "ไม่มีกำหนด"}</p>
                {sanction.revoked_at ? <p className="mt-1 text-sm text-accent">ถูกยกเลิกแล้ว</p> : null}
                {eligibleSanctions.some((item) => item.id === sanction.id) ? (
                  <button className={buttonClass("secondary", "mt-2 min-h-9 px-3 text-xs")} onClick={() => setAppealSanctionId(sanction.id)} type="button">
                    ยื่นอุทธรณ์
                  </button>
                ) : null}
              </li>
            ))}
            {sanctions.length === 0 ? <li className="text-sm text-muted">ไม่มีประวัติ Sanction</li> : null}
          </ul>
          {appealSanctionId ? (
            <form className="mt-4 grid gap-3 border-t border-line pt-4" onSubmit={(event) => void submitAppeal(event)}>
              <p className="text-sm">อุทธรณ์ Sanction {appealSanctionId}</p>
              <label className="sr-only" htmlFor="appeal-reason">เหตุผลในการอุทธรณ์</label>
              <textarea className="min-h-28 rounded-lg border border-line bg-background p-3 text-sm" id="appeal-reason" maxLength={2000} minLength={10} onChange={(event) => setAppealReason(event.target.value)} required value={appealReason} />
              <div className="flex gap-2">
                <button className={buttonClass("primary")} disabled={pending} type="submit">ส่ง Appeal</button>
                <button className={buttonClass("secondary")} onClick={() => setAppealSanctionId("")} type="button">ยกเลิก</button>
              </div>
            </form>
          ) : null}
          <h3 className="mt-6 font-semibold">คำอุทธรณ์ของคุณ</h3>
          <ul className="mt-2 grid gap-2">
            {appeals.map((appeal) => (
              <li className="rounded-lg border border-line bg-background p-3 text-sm" key={appeal.id}>
                <p className="font-semibold">{appeal.status} · {new Date(appeal.created_at).toLocaleDateString()}</p>
                <p className="mt-1 text-muted">{appeal.decision_reason ?? "รอการพิจารณา"}</p>
              </li>
            ))}
            {appeals.length === 0 ? <li className="text-sm text-muted">ยังไม่มีคำอุทธรณ์</li> : null}
          </ul>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xl font-semibold">Feedback ที่คุณส่ง</h2>
          <ul className="mt-4 grid gap-2">
            {feedback.map((entry) => (
              <li className="rounded-lg border border-line bg-background p-3 text-sm" key={entry.id}>
                <p className="font-semibold">{entry.category.replaceAll("_", " ")}{entry.rating === null ? "" : ` · ${entry.rating}/5`}</p>
                <p className="mt-1 whitespace-pre-wrap text-muted">{entry.comment || "ไม่มีความเห็นเพิ่มเติม"}</p>
                <p className="mt-1 text-xs text-muted">Match {entry.match_id} · {new Date(entry.created_at).toLocaleDateString()}</p>
              </li>
            ))}
            {feedback.length === 0 ? <li className="text-sm text-muted">ยังไม่มี Feedback ที่ส่ง</li> : null}
          </ul>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xl font-semibold">สถานะ Report ที่คุณส่ง</h2>
          <ul className="mt-4 grid gap-2">
            {reports.map((report) => (
              <li className="rounded-lg border border-line bg-background p-3 text-sm" key={report.id}>
                <p className="font-semibold">{report.category.replaceAll("_", " ")} · {report.status}</p>
                <p className="mt-1 text-muted">{report.description || "ไม่มีคำอธิบายเพิ่มเติม"} · {new Date(report.submitted_at).toLocaleDateString()}</p>
              </li>
            ))}
            {reports.length === 0 ? <li className="text-sm text-muted">ยังไม่มี Report</li> : null}
          </ul>
          <p className="mt-3 text-xs leading-5 text-muted">ไม่แสดงว่าใครถูกรายงานแก่ผู้เล่นคนอื่น และไม่สามารถอัปโหลด Evidence จนกว่าจะตั้งค่า Private Storage</p>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xl font-semibold">การแจ้งเตือน</h2>
          <ul className="mt-4 grid gap-2">
            {notifications.map((notification) => (
              <li className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-line bg-background p-3" key={notification.id}>
                <div>
                  <p className="font-semibold">{notification.title}{notification.read_at ? "" : " · ใหม่"}</p>
                  <p className="mt-1 text-sm text-muted">{notification.body}</p>
                  <p className="mt-1 text-xs text-muted">{new Date(notification.created_at).toLocaleString()}</p>
                </div>
                {!notification.read_at ? <button className={buttonClass("secondary", "min-h-9 px-3 text-xs")} disabled={pending} onClick={() => void markRead(notification.id)} type="button">อ่านแล้ว</button> : null}
              </li>
            ))}
            {notifications.length === 0 ? <li className="text-sm text-muted">ไม่มีการแจ้งเตือน</li> : null}
          </ul>
        </section>
        <SiteFooter />
      </main>
    </>
  );
}
