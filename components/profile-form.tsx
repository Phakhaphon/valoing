"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveProfile } from "@/app/dashboard/actions";
import { Alert } from "@/components/ui/alert";
import { buttonClass, inputClass } from "@/components/ui/classes";
import { Field, SelectControl } from "@/components/ui/field";
import { rankTiers } from "@/lib/validations/profile";

export type ProfileFormValues = {
  mainRole: string;
  secondaryRole: string;
  tertiaryRole: string;
  rankTier: string;
  kda: string;
};

const roleOptions = [
  ["duelist", "Duelist"],
  ["controller", "Controller"],
  ["initiator", "Initiator"],
  ["sentinel", "Sentinel"],
] as const;

export function ProfileForm({
  initialValues,
}: {
  initialValues: ProfileFormValues;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(saveProfile, {});
  const [mainRole, setMainRole] = useState(initialValues.mainRole);
  const [secondaryRole, setSecondaryRole] = useState(initialValues.secondaryRole);
  const [tertiaryRole, setTertiaryRole] = useState(initialValues.tertiaryRole);
  const [rankTier, setRankTier] = useState(initialValues.rankTier);
  const [kda, setKda] = useState(initialValues.kda);
  const messageRef = useRef<HTMLDivElement>(null);
  const rolesConflict = !mainRole ||
    (Boolean(secondaryRole) && mainRole === secondaryRole) ||
    (Boolean(tertiaryRole) && (tertiaryRole === mainRole || tertiaryRole === secondaryRole));
  const kdaValue = Number(kda);
  const kdaInvalid = !/^\d+(?:\.\d{1,2})?$/.test(kda) || !Number.isFinite(kdaValue) || kdaValue < 0 || kdaValue > 20;
  const blocked = rolesConflict || !(rankTiers as readonly string[]).includes(rankTier) || kdaInvalid;

  useEffect(() => {
    if (!state.error && !state.message) return;
    const node = messageRef.current;
    if (node) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      node.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
      node.focus();
    }
    if (state.message) router.refresh();
  }, [router, state.error, state.message]);

  return (
    <form action={formAction} className="grid gap-6">
      <fieldset className="grid gap-4">
        <legend className="text-base font-semibold">ตำแหน่งที่เล่น</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field htmlFor="mainRole" label="ตำแหน่งหลัก">
            <SelectControl
              id="mainRole"
              name="mainRole"
              onChange={(event) => setMainRole(event.target.value)}
              required
              value={mainRole}
            >
              <option value="">เลือกตำแหน่งหลัก</option>
              {roleOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </SelectControl>
          </Field>
          <Field htmlFor="secondaryRole" label="ตำแหน่งรอง">
            <SelectControl
              id="secondaryRole"
              name="secondaryRole"
              onChange={(event) => setSecondaryRole(event.target.value)}
              value={secondaryRole}
            >
              <option value="">ไม่ระบุ</option>
              {roleOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </SelectControl>
          </Field>
          <Field htmlFor="tertiaryRole" label="ตำแหน่งเพิ่มเติม">
            <SelectControl
              id="tertiaryRole"
              name="tertiaryRole"
              onChange={(event) => setTertiaryRole(event.target.value)}
              value={tertiaryRole}
            >
              <option value="">ไม่ระบุ</option>
              {roleOptions
                .filter(([value]) => value !== mainRole && value !== secondaryRole)
                .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </SelectControl>
          </Field>
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="text-base font-semibold">ข้อมูลสำหรับจับคู่</legend>
        <p className="text-sm leading-6 text-muted">ข้อมูลนี้กรอกเองและยังไม่ผ่านการยืนยันจาก Riot</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field htmlFor="rankTier" label="Rank">
            <SelectControl
              id="rankTier"
              name="rankTier"
              onChange={(event) => setRankTier(event.target.value)}
              required
              value={rankTier}
            >
              <option value="">เลือก Rank</option>
              {rankTiers.map((rank) => <option key={rank} value={rank}>{rank}</option>)}
            </SelectControl>
          </Field>
          <Field
            hint="(Kills + Assists) ÷ Deaths · สูงสุด 20"
            hintId="kda-hint"
            htmlFor="kda"
            label="KDA"
          >
            <input
              aria-describedby="kda-hint"
              className={inputClass}
              id="kda"
              inputMode="decimal"
              max={20}
              min={0}
              name="kda"
              onChange={(event) => setKda(event.target.value)}
              required
              step="0.01"
              type="number"
              value={kda}
            />
          </Field>
        </div>
      </fieldset>

      <div className="grid gap-3 border-t border-line pt-5">
        {rolesConflict ? <Alert tone="warning">เลือกตำแหน่งหลัก และเลือกตำแหน่งซ้ำกันไม่ได้</Alert> : null}
        {kdaInvalid && kda !== "" ? <Alert tone="warning">KDA ต้องเป็นตัวเลขตั้งแต่ 0 ถึง 20 และมีทศนิยมไม่เกิน 2 ตำแหน่ง</Alert> : null}
        {state.error || state.message ? (
          <div ref={messageRef} tabIndex={-1}>
            {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
            {state.message ? <Alert tone="success">{state.message}</Alert> : null}
          </div>
        ) : null}
        <button
          aria-busy={isPending}
          className={buttonClass("primary", "w-full sm:w-auto sm:justify-self-end")}
          disabled={isPending || blocked}
          type="submit"
        >
          {isPending ? "กำลังบันทึก" : "บันทึกโปรไฟล์"}
        </button>
      </div>
    </form>
  );
}
