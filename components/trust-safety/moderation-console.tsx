"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/classes";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

type ReportItem = {
  id: string;
  caseId: string | null;
  reporterName: string | null;
  reporterUserId: string;
  reportedName: string | null;
  reportedUserId: string;
  category: string;
  description: string | null;
  status: string;
  priority: string;
  assignedModeratorId: string | null;
  matchCode: string;
  submittedAt: string;
};
type AppealItem = {
  id: string;
  userName: string | null;
  userId: string;
  reason: string;
  status: string;
  sanctionType: string;
  sanctionCreatedBy: string;
  sanctionExpiresAt: string | null;
};
type AuditItem = {
  id: string;
  actor_user_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  reason: string;
  created_at: string;
};
type Metrics = {
  submittedReports: number;
  underReview: number;
  needsInformation: number;
  actionTaken: number;
  noAction: number;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const body = await response.json() as T & { error?: string; success?: boolean };
  if (!response.ok || body.success === false) throw new Error(body.error ?? "ดำเนินการไม่สำเร็จ");
  return body;
}

function ModerationReport({
  report,
  isAdmin,
  pending,
  onAction,
}: {
  report: ReportItem;
  isAdmin: boolean;
  pending: boolean;
  onAction: (action: () => Promise<void>, message: string) => void;
}) {
  const [decisionCode, setDecisionCode] = useState("NO_ACTION");
  const [reason, setReason] = useState("");
  const [durationHours, setDurationHours] = useState(24);
  const caseId = report.caseId;

  async function assign() {
    if (!caseId) return;
    await requestJson(`/api/admin/moderation/cases/${caseId}/assign`, { method: "POST" });
  }

  async function decide(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!caseId) return;
    await requestJson(`/api/admin/moderation/cases/${caseId}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decisionCode,
        reason,
        durationHours: ["TEMPORARY_RESTRICTION", "QUEUE_RESTRICTION", "TEMPORARY_SUSPENSION"].includes(decisionCode)
          ? Number(durationHours)
          : null,
      }),
    });
  }

  return (
    <article className="rounded-xl border border-line bg-background p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{report.category.replaceAll("_", " ")} · {report.priority} · {report.status}</p>
          <p className="mt-1 text-sm text-muted">Match {report.matchCode} · ส่ง {new Date(report.submittedAt).toLocaleString()}</p>
        </div>
        <div className="text-right text-xs text-muted">
          <p>ผู้รายงาน: {report.reporterName ?? report.reporterUserId}</p>
          <p>ผู้ถูกรายงาน: {report.reportedName ?? report.reportedUserId}</p>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{report.description || "ไม่มีคำอธิบายเพิ่มเติม"}</p>
      <p className="mt-2 text-xs text-muted">Reporter identity แสดงเฉพาะผู้ดูแลที่ได้รับสิทธิ์ ห้ามนำไปเปิดเผยกับผู้ถูกรายงาน</p>
      {caseId ? (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <button className={buttonClass("secondary")} disabled={pending || report.status !== "SUBMITTED"} onClick={() => onAction(assign, "รับ Case ตรวจสอบแล้ว")} type="button">รับ Case</button>
          {report.status !== "ACTION_TAKEN" && report.status !== "NO_ACTION" && report.status !== "CLOSED" ? (
            <form className="grid w-full gap-3 border-t border-line pt-4 sm:grid-cols-2" onSubmit={(event) => onAction(() => decide(event), "บันทึกผลการตรวจสอบแล้ว")}>
              <label className="grid gap-1 text-sm">
                ผลการตรวจสอบ
                <select className="min-h-11 rounded-lg border border-line bg-surface px-3" onChange={(event) => setDecisionCode(event.target.value)} value={decisionCode}>
                  <option value="NO_ACTION">No action</option>
                  <option value="WARNING">Warning</option>
                  <option value="TEMPORARY_RESTRICTION">Temporary restriction</option>
                  <option value="QUEUE_RESTRICTION">Queue restriction</option>
                  <option value="TEMPORARY_SUSPENSION">Temporary suspension</option>
                  {isAdmin ? <option value="PERMANENT_SUSPENSION">Permanent suspension</option> : null}
                </select>
              </label>
              {["TEMPORARY_RESTRICTION", "QUEUE_RESTRICTION", "TEMPORARY_SUSPENSION"].includes(decisionCode) ? (
                <label className="grid gap-1 text-sm">
                  ระยะเวลา (ชั่วโมง, สูงสุด 720)
                  <input className="min-h-11 rounded-lg border border-line bg-surface px-3" max={720} min={1} onChange={(event) => setDurationHours(Number(event.target.value))} required type="number" value={durationHours} />
                </label>
              ) : null}
              <label className="grid gap-1 text-sm sm:col-span-2">
                เหตุผลสำหรับ Audit และการแจ้งผู้ใช้ (อย่างน้อย 10 ตัวอักษร)
                <textarea className="min-h-24 rounded-lg border border-line bg-surface p-3" maxLength={2000} minLength={10} onChange={(event) => setReason(event.target.value)} required value={reason} />
              </label>
              <button className={buttonClass("primary", "sm:col-span-2")} disabled={pending || !caseId} type="submit">บันทึกผล</button>
            </form>
          ) : null}
        </div>
      ) : <p className="mt-3 text-sm text-danger">Case นี้ไม่มี Case ID ที่ใช้งานได้</p>}
    </article>
  );
}

export function ModerationConsole({ isAdmin }: { isAdmin: boolean }) {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [appeals, setAppeals] = useState<AppealItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [roleUserId, setRoleUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState<"MODERATOR" | "ADMIN">("MODERATOR");
  const [roleEnabled, setRoleEnabled] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const refresh = useCallback(async () => {
    const [reportResult, appealResult, auditResult] = await Promise.all([
      requestJson<{ reports: ReportItem[]; metrics: Metrics }>("/api/admin/moderation/reports"),
      requestJson<{ appeals: AppealItem[] }>("/api/admin/moderation/appeals?status=SUBMITTED"),
      isAdmin ? requestJson<{ logs: AuditItem[] }>("/api/admin/moderation/audit-logs") : Promise.resolve({ logs: [] as AuditItem[] }),
    ]);
    setReports(reportResult.reports);
    setMetrics(reportResult.metrics);
    setAppeals(appealResult.appeals);
    setAuditLogs(auditResult.logs);
  }, [isAdmin]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        await refresh();
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "โหลดข้อมูล Moderation ไม่สำเร็จ");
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

  async function decideAppeal(appeal: AppealItem, decision: "UPHELD" | "REVERSED" | "MODIFIED") {
    const reason = window.prompt("เหตุผลในการพิจารณาอุทธรณ์ (อย่างน้อย 10 ตัวอักษร)");
    if (reason === null) return;
    let newExpiresAt: string | null = null;
    if (decision === "MODIFIED") {
      const expiry = window.prompt("วันหมดอายุใหม่ในรูปแบบ ISO 8601", appeal.sanctionExpiresAt ?? "");
      if (expiry === null) return;
      const parsedExpiry = new Date(expiry);
      if (Number.isNaN(parsedExpiry.getTime())) {
        setError("วันหมดอายุใหม่ไม่ถูกต้อง");
        return;
      }
      newExpiresAt = parsedExpiry.toISOString();
    }
    await runAction(async () => {
      await requestJson(`/api/admin/appeals/${appeal.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason, newExpiresAt }),
      });
    }, "บันทึกผลอุทธรณ์แล้ว");
  }

  async function setRole(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async () => {
      await requestJson("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: roleUserId.trim(), role: selectedRole, enabled: roleEnabled }),
      });
      setRoleUserId("");
    }, roleEnabled ? "กำหนดสิทธิ์แล้ว" : "ถอนสิทธิ์แล้ว");
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-6" id="main">
        <header>
          <p className="text-sm font-medium text-accent">TRUST & SAFETY</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Moderation Dashboard</h1>
          <p className="mt-2 text-sm text-muted">{isAdmin ? "Admin access" : "Moderator access"} · ทุกการตัดสินใจถูกบันทึกใน Audit Log</p>
        </header>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {message ? <Alert tone="success">{message}</Alert> : null}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5" aria-label="Moderation metrics">
          {[
            ["ส่งใหม่", metrics?.submittedReports],
            ["กำลังตรวจ", metrics?.underReview],
            ["รอข้อมูล", metrics?.needsInformation],
            ["ดำเนินการแล้ว", metrics?.actionTaken],
            ["ไม่มีการลงโทษ", metrics?.noAction],
          ].map(([label, value]) => (
            <article className="rounded-xl border border-line bg-surface p-4" key={String(label)}>
              <p className="text-sm text-muted">{String(label)}</p><p className="mt-2 text-2xl font-semibold">{value ?? "—"}</p>
            </article>
          ))}
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xl font-semibold">Report Queue</h2>
          <ul className="mt-4 grid gap-3">
            {reports.map((report) => (
              <li key={report.id}>
                <ModerationReport isAdmin={isAdmin} onAction={(action, text) => void runAction(action, text)} pending={pending} report={report} />
              </li>
            ))}
            {reports.length === 0 ? <li className="text-sm text-muted">ไม่มี Report ในคิว</li> : null}
          </ul>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xl font-semibold">Appeals</h2>
          <ul className="mt-4 grid gap-3">
            {appeals.map((appeal) => (
              <li className="rounded-lg border border-line bg-background p-4" key={appeal.id}>
                <p className="font-semibold">{appeal.userName ?? appeal.userId} · {appeal.sanctionType}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{appeal.reason}</p>
                <p className="mt-2 text-xs text-muted">ผู้ตัดสินเดิม: {appeal.sanctionCreatedBy} · หมดอายุ {appeal.sanctionExpiresAt ? new Date(appeal.sanctionExpiresAt).toLocaleString() : "ไม่มีกำหนด"}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={buttonClass("secondary")} disabled={pending} onClick={() => void decideAppeal(appeal, "UPHELD")} type="button">ยืนยัน Sanction</button>
                  <button className={buttonClass("secondary")} disabled={pending} onClick={() => void decideAppeal(appeal, "REVERSED")} type="button">กลับคำตัดสิน</button>
                  {appeal.sanctionExpiresAt ? <button className={buttonClass("secondary")} disabled={pending} onClick={() => void decideAppeal(appeal, "MODIFIED")} type="button">แก้ไขวันหมดอายุ</button> : null}
                </div>
              </li>
            ))}
            {appeals.length === 0 ? <li className="text-sm text-muted">ไม่มี Appeal รอพิจารณา</li> : null}
          </ul>
        </section>

        {isAdmin ? (
          <>
            <section className="rounded-xl border border-line bg-surface p-5">
              <h2 className="text-xl font-semibold">กำหนด Moderator / Admin</h2>
              <p className="mt-2 text-sm text-muted">ใช้ UUID ของบัญชีที่มีอยู่แล้วเท่านั้น โปรดปฏิบัติตาม least privilege</p>
              <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]" onSubmit={(event) => void setRole(event)}>
                <label className="sr-only" htmlFor="trust-user-id">User ID</label>
                <input autoComplete="off" className="min-h-11 rounded-lg border border-line bg-background px-3 text-sm" id="trust-user-id" onChange={(event) => setRoleUserId(event.target.value)} placeholder="User UUID" value={roleUserId} />
                <label className="sr-only" htmlFor="trust-role">Role</label>
                <select className="min-h-11 rounded-lg border border-line bg-background px-3 text-sm" id="trust-role" onChange={(event) => setSelectedRole(event.target.value as "MODERATOR" | "ADMIN")} value={selectedRole}>
                  <option value="MODERATOR">Moderator</option><option value="ADMIN">Admin</option>
                </select>
                <select aria-label="การเปลี่ยนสิทธิ์" className="min-h-11 rounded-lg border border-line bg-background px-3 text-sm" onChange={(event) => setRoleEnabled(event.target.value === "true")} value={String(roleEnabled)}>
                  <option value="true">ให้สิทธิ์</option><option value="false">ถอนสิทธิ์</option>
                </select>
                <button className={buttonClass("primary")} disabled={pending || !roleUserId.trim()} type="submit">{roleEnabled ? "บันทึกสิทธิ์" : "ถอนสิทธิ์"}</button>
              </form>
            </section>
            <section className="rounded-xl border border-line bg-surface p-5">
              <h2 className="text-xl font-semibold">Audit Logs</h2>
              <ul className="mt-4 grid gap-2">
                {auditLogs.map((entry) => (
                  <li className="rounded-lg border border-line bg-background p-3 text-sm" key={entry.id}>
                    <p className="font-semibold">{entry.action} · {entry.target_type} · {new Date(entry.created_at).toLocaleString()}</p>
                    <p className="mt-1 text-muted">{entry.reason}</p>
                    <p className="mt-1 break-all text-xs text-muted">{entry.actor_user_id} → {entry.target_id}</p>
                  </li>
                ))}
                {auditLogs.length === 0 ? <li className="text-sm text-muted">ไม่มี Audit Log</li> : null}
              </ul>
            </section>
          </>
        ) : null}
        <SiteFooter />
      </main>
    </>
  );
}
