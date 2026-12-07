"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonClass, inputClass } from "@/components/ui/classes";
import { Field } from "@/components/ui/field";

type SkillSnapshot = {
  match_count: number;
  data_source: string;
};
type SkillScore = {
  skill_score: number;
  confidence_score: number;
  scoring_version: string;
  calculated_at: string;
};
type ApiResult = {
  success?: boolean;
  error?: string;
  snapshot?: SkillSnapshot | null;
  score?: SkillScore | null;
  [key: string]: unknown;
};

function dateInputToTimestamp(value: FormDataEntryValue | null, endOfDay = false) {
  const date = value?.toString();
  if (!date) throw new Error("กรุณาระบุช่วงเวลาของสถิติ");
  const today = new Date();
  const todayValue = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
  if (endOfDay && date === todayValue) return today.toISOString();
  const timestamp = new Date(`${date}T${endOfDay ? "23:59:59.999" : "00:00:00"}`);
  if (!Number.isFinite(timestamp.getTime())) throw new Error("วันที่สถิติไม่ถูกต้อง");
  return timestamp.toISOString();
}

export function SkillSnapshotForm() {
  const [snapshot, setSnapshot] = useState<SkillSnapshot | null>(null);
  const [score, setScore] = useState<SkillScore | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function load() {
    const response = await fetch("/api/profile/skill", { cache: "no-store" });
    const body = await response.json() as ApiResult;
    if (!response.ok || !body.success) throw new Error(body.error ?? "โหลดข้อมูล Skill ไม่สำเร็จ");
    setSnapshot(body.snapshot ?? null);
    setScore(body.score ?? null);
  }

  useEffect(() => {
    let active = true;
    void fetch("/api/profile/skill", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as ApiResult;
        if (!response.ok || !body.success) throw new Error(body.error ?? "โหลดข้อมูล Skill ไม่สำเร็จ");
        if (active) {
          setSnapshot(body.snapshot ?? null);
          setScore(body.score ?? null);
        }
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "โหลดข้อมูล Skill ไม่สำเร็จ");
      });
    return () => { active = false; };
  }, []);

  async function saveSnapshot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    const formData = new FormData(event.currentTarget);
    const numberValue = (name: string) => {
      const value = formData.get(name)?.toString().trim();
      return value ? Number(value) : null;
    };
    try {
      const response = await fetch("/api/profile/skill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acs: numberValue("acs"),
          killsAvg: numberValue("killsAvg"),
          deathsAvg: numberValue("deathsAvg"),
          assistsAvg: numberValue("assistsAvg"),
          kad: numberValue("kad"),
          winRate: numberValue("winRate"),
          headshotRate: numberValue("headshotRate"),
          matchCount: numberValue("matchCount"),
          periodStart: dateInputToTimestamp(formData.get("periodStart")),
          periodEnd: dateInputToTimestamp(formData.get("periodEnd"), true),
        }),
      });
      const body = await response.json() as ApiResult;
      if (!response.ok || !body.success) throw new Error(body.error ?? "บันทึก Skill Snapshot ไม่สำเร็จ");
      setMessage("บันทึกสถิติแล้ว กำลังคำนวณ Skill Score จากข้อมูลเปรียบเทียบที่เพียงพอ");
      await recalculate();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "บันทึก Skill Snapshot ไม่สำเร็จ");
    } finally {
      setPending(false);
    }
  }

  async function recalculate() {
    const response = await fetch("/api/profile/skill/recalculate", { method: "POST" });
    const body = await response.json() as ApiResult;
    if (!response.ok || !body.success) throw new Error(body.error ?? "คำนวณ Skill Score ไม่สำเร็จ");
    if (body.score === null) {
      setMessage("ยังคำนวณ Skill Score ไม่ได้: ต้องมีข้อมูลสดและกลุ่มเปรียบเทียบอย่างน้อย 20 คน");
      return;
    }
    setMessage(`คำนวณ Skill Score แล้ว · ${String(body.score)}/100`);
  }

  return (
    <section aria-labelledby="skill-snapshot-title" className="grid gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6">
      <div>
        <h2 className="text-xl font-semibold" id="skill-snapshot-title">Skill Score ภายใน FindFive</h2>
        <p className="mt-1 text-sm leading-6 text-muted">
          สถิติที่กรอกเองไม่ใช่ข้อมูล Riot Verified และ Skill Score ไม่ใช่ Riot MMR
          คะแนนคำนวณจาก Percentile ของข้อมูลผู้เล่นที่มีตัวอย่างเพียงพอ
        </p>
      </div>
      {score ? (
        <div className="grid gap-2 rounded-lg border border-line bg-background p-4 sm:grid-cols-3">
          <p><span className="text-sm text-muted">Skill Score</span><br /><strong>{score.skill_score}/100</strong></p>
          <p><span className="text-sm text-muted">ความมั่นใจ</span><br /><strong>{Math.round(score.confidence_score * 100)}%</strong></p>
          <p><span className="text-sm text-muted">เวอร์ชันสูตร</span><br /><strong>{score.scoring_version}</strong></p>
        </div>
      ) : (
        <p className="text-sm text-muted">
          {snapshot
            ? `มี Snapshot ${snapshot.match_count} แมตช์ (${snapshot.data_source}) แต่ยังไม่มีข้อมูลเปรียบเทียบเพียงพอสำหรับคำนวณคะแนน`
            : "ยังไม่มี Skill Snapshot"}
        </p>
      )}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="info">{message}</Alert> : null}
      <form className="grid gap-4" onSubmit={(event) => void saveSnapshot(event)}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field htmlFor="skillKills" label="ค่าเฉลี่ย Kills">
            <input className={inputClass} id="skillKills" max="1000" min="0" name="killsAvg" step="0.01" type="number" />
          </Field>
          <Field htmlFor="skillDeaths" label="ค่าเฉลี่ย Deaths">
            <input className={inputClass} id="skillDeaths" max="1000" min="0" name="deathsAvg" step="0.01" type="number" />
          </Field>
          <Field htmlFor="skillAssists" label="ค่าเฉลี่ย Assists">
            <input className={inputClass} id="skillAssists" max="1000" min="0" name="assistsAvg" step="0.01" type="number" />
          </Field>
          <Field hint="คะแนนเฉลี่ยต่อแมตช์" htmlFor="skillAcs" label="ACS">
            <input className={inputClass} id="skillAcs" max="2000" min="0" name="acs" step="0.01" type="number" />
          </Field>
          <Field hint="เช่น 1.25" htmlFor="skillKad" label="KAD">
            <input className={inputClass} id="skillKad" max="20" min="0" name="kad" step="0.001" type="number" />
          </Field>
          <Field hint="0–100%" htmlFor="skillWinRate" label="Win Rate">
            <input className={inputClass} id="skillWinRate" max="100" min="0" name="winRate" step="0.01" type="number" />
          </Field>
          <Field hint="0–100%" htmlFor="skillHeadshot" label="Headshot %">
            <input className={inputClass} id="skillHeadshot" max="100" min="0" name="headshotRate" step="0.01" type="number" />
          </Field>
          <Field htmlFor="skillMatchCount" label="จำนวนแมตช์ในตัวอย่าง">
            <input className={inputClass} id="skillMatchCount" max="10000" min="1" name="matchCount" required type="number" />
          </Field>
          <Field htmlFor="skillPeriodStart" label="ช่วงข้อมูลเริ่มต้น">
            <input className={inputClass} id="skillPeriodStart" name="periodStart" required type="date" />
          </Field>
          <Field htmlFor="skillPeriodEnd" label="ช่วงข้อมูลสิ้นสุด">
            <input className={inputClass} id="skillPeriodEnd" name="periodEnd" required type="date" />
          </Field>
        </div>
        <div className="flex flex-wrap gap-3">
          <button className={buttonClass("primary")} disabled={pending} type="submit">
            {pending ? "กำลังบันทึก" : "บันทึกและคำนวณ"}
          </button>
          <button
            className={buttonClass("secondary")}
            disabled={pending || !snapshot}
            onClick={() => {
              setPending(true);
              setError("");
              void recalculate()
                .then(load)
                .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "คำนวณ Skill Score ไม่สำเร็จ"))
                .finally(() => setPending(false));
            }}
            type="button"
          >
            คำนวณใหม่
          </button>
        </div>
      </form>
    </section>
  );
}
