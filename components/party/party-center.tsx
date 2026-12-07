"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  clearPartyInvite,
  closeParty,
  createParty,
  invitePlayerToParty,
  joinParty,
  kickPartyMember,
  leaveParty,
  readPartyInvite,
  respondToPartyInvitation,
  searchPartyPlayersAction,
  savePartyInvite,
  transferPartyLeader,
  updatePartyRoles,
  type PartyActionState,
  type PartyPlayerOption,
  type PartyPlayerSearchState,
} from "@/app/party/actions";
import { createClient } from "@/lib/supabase/client";
import { Alert } from "@/components/ui/alert";
import { buttonClass, inputClass } from "@/components/ui/classes";
import { Field } from "@/components/ui/field";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ProfileForm, type ProfileFormValues } from "@/components/profile-form";
import { InlineFindTeam } from "@/components/matching/inline-find-team";
import type { PartyRoomView } from "@/lib/party/types";

type ProfileData = {
  displayName: string;
  region: string;
  mainRole: string;
  secondaryRole: string;
  tertiaryRole: string;
  rankTier: string;
  rr: number | null;
  kda: string;
};

type InvitationData = {
  invitation_id: string;
  party_id: string;
  inviter_name: string;
  created_at: string;
  member_count: number;
};

function PartyInvitationRealtime({ userId }: { userId: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`party-invitations:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "party_invitations", filter: `invited_user_id=eq.${userId}` },
        () => router.refresh(),
      )
      .subscribe();
    const refreshTimer = window.setInterval(() => router.refresh(), 30000);

    return () => {
      window.clearInterval(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [router, userId]);

  return null;
}

const roleLabels: Record<string, string> = {
  duelist: "Duelist",
  controller: "Controller",
  initiator: "Initiator",
  sentinel: "Sentinel",
};

const regionLabels: Record<string, string> = {
  AMER: "Americas",
  EU: "Europe",
  AP: "Asia Pacific",
  KR: "Korea",
};

export function PartyCenter({
  initialParty,
  initialProfile,
  invitations,
  invitationError,
  userId,
}: {
  initialParty: PartyRoomView | null;
  initialProfile: ProfileData;
  invitations: InvitationData[];
  invitationError: string | null;
  userId: string;
}) {
  if (initialParty) {
    return <PartyRoom party={initialParty} profile={initialProfile} userId={userId} />;
  }

  return <PartyLobby profile={initialProfile} invitations={invitations} invitationError={invitationError} userId={userId} />;
}

function PartyLobby({ profile, invitations, invitationError, userId }: { profile: ProfileData; invitations: InvitationData[]; invitationError: string | null; userId: string }) {
  const profileValues: ProfileFormValues = {
    mainRole: profile.mainRole,
    secondaryRole: profile.secondaryRole,
    tertiaryRole: profile.tertiaryRole,
    rankTier: profile.rankTier,
    kda: profile.kda,
  };
  return (
    <>
      <SiteHeader />
      {!invitationError ? <PartyInvitationRealtime userId={userId} /> : null}

      <main className="mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-6xl flex-col justify-center px-4 py-8 sm:px-6" id="main">
        <div className="w-full">
          <header className="mb-8 text-center sm:mb-10">
            <p className="text-xs font-bold tracking-[0.24em] text-accent">FIND YOUR FIVE</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">พร้อมลุยไปด้วยกัน?</h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-muted sm:text-base">
              ตรวจสอบโปรไฟล์ แล้วรวมทีมให้ครบก่อนออกไปคว้าชัยชนะ
            </p>
          </header>
          <section aria-label="โปรไฟล์ผู้เล่น" className="mx-auto mb-6 w-full max-w-xl rounded-2xl border border-white/10 bg-gradient-to-br from-surface-raised to-surface p-5 shadow-[0_24px_70px_-42px_rgba(0,0,0,0.9)] sm:mb-8 sm:p-6">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-4">
                  <h2 className="text-xl font-bold sm:text-2xl">{profile.displayName}</h2>
                  <a aria-label="แก้ไขโปรไฟล์" className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-muted transition-colors hover:border-accent/40 hover:text-accent" href="#edit-profile-modal" title="แก้ไขโปรไฟล์">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </a>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-4">
                  <div className="rounded-xl bg-background/55 p-3">
                    <span className="block text-[10px] font-semibold tracking-wider text-muted">RANK</span>
                    <span className="mt-1 block text-sm font-semibold">{profile.rankTier || "ยังไม่ระบุ"}</span>
                  </div>
                  <div className="rounded-xl bg-background/55 p-3">
                    <span className="block text-[10px] font-semibold tracking-wider text-muted">MAIN ROLE</span>
                    <span className="mt-1 block text-sm font-semibold">{roleLabels[profile.mainRole] ?? "ยังไม่ระบุ"}</span>
                    <span className="text-xs text-muted">{regionLabels[profile.region] ?? profile.region} · KDA {profile.kda || "—"}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section aria-label="ช่องสมาชิกทีม" className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {[1, 2, 3, 4].map((slot) => (
              <a
                aria-label={`เชิญเพื่อนเข้าร่วมช่อง ${slot}`}
                href="#invite-friends-modal"
                key={slot}
                className="group relative grid aspect-[1.45] place-items-center overflow-hidden rounded-2xl border border-dashed border-white/15 bg-gradient-to-br from-surface-raised/90 to-surface/70 transition-colors hover:border-accent/40 sm:aspect-[1.2]"
              >
                <div aria-hidden="true" className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
                <div className="text-center">
                  <span aria-hidden="true" className="mx-auto grid size-11 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-2xl font-light text-accent transition-transform group-hover:scale-110">+</span>
                  <span className="mt-3 block text-[10px] font-bold tracking-[0.18em] text-muted">OPEN SLOT {slot}</span>
                </div>
              </a>
            ))}
          </section>

          {invitations.length ? <InvitationInbox invitations={invitations} /> : null}

          <InlineFindTeam />
          <div className="flex flex-col justify-center gap-4 sm:flex-row">
            <a className={buttonClass("secondary", "min-h-12 px-8")} href="#party-settings-modal">
              Party setting
            </a>
          </div>
        </div>
      </main>

      <SiteFooter />
      <AnchorModal id="edit-profile-modal" title="Edit Profile">
        <ProfileForm initialValues={profileValues} />
      </AnchorModal>
      <AnchorModal id="party-settings-modal" title="Party setting">
        <div className="grid gap-6">
          <p className="text-sm leading-6 text-muted">สร้าง Party หรือกรอก Team Party Code ที่เพื่อนส่งให้ เพื่อเข้าร่วมทีม</p>
          <CreatePartyForm />
          <div className="border-t border-line pt-5"><JoinPartyForm /></div>
        </div>
      </AnchorModal>
      <AnchorModal id="invite-friends-modal" title="เชิญเพื่อนเข้าทีม">
        <p className="mb-4 text-sm leading-6 text-muted">ค้นหาชื่อผู้เล่นเพื่อส่งคำเชิญ โดยต้องสร้าง Party ก่อน</p>
        {invitationError ? <Alert tone="warning">{invitationError}</Alert> : null}
        <a className={buttonClass("primary")} href="#party-settings-modal">สร้าง Party ก่อนเชิญ</a>
      </AnchorModal>
    </>
  );
}

const initialState: PartyActionState = {};
const roleOptions = [
  ["duelist", "Duelist"],
  ["controller", "Controller"],
  ["initiator", "Initiator"],
  ["sentinel", "Sentinel"],
] as const;

function AnchorModal({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div aria-labelledby={`${id}-title`} aria-modal="true" className="anchor-modal" id={id} role="dialog" tabIndex={-1}>
      <a aria-label="ปิดหน้าต่าง" className="anchor-modal-backdrop" href="#" />
      <div className="anchor-modal-panel">
        <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
          <h2 className="text-xl font-bold" id={`${id}-title`}>{title}</h2>
          <a aria-label="ปิดหน้าต่าง" className={buttonClass("secondary", "min-h-9 px-3")} href="#">ปิด</a>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

function InvitationInbox({ invitations }: { invitations: InvitationData[] }) {
  return (
    <section aria-labelledby="party-invitations-title" className="mx-auto mb-8 w-full max-w-3xl rounded-2xl border border-accent/20 bg-accent-soft/20 p-5">
      <h2 className="text-lg font-bold" id="party-invitations-title">คำเชิญเข้าทีม</h2>
      <ul className="mt-3 grid gap-3">
        {invitations.map((invitation) => (
          <li className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-background/60 p-4 sm:flex-row sm:items-center" key={invitation.invitation_id}>
            <div>
              <p className="font-semibold">{invitation.inviter_name} เชิญคุณเข้าร่วมทีม</p>
              <p className="mt-1 text-xs text-muted">สมาชิก {invitation.member_count}/5 คน</p>
            </div>
            <div className="flex gap-2">
              <InvitationResponseForm invitationId={invitation.invitation_id} response="accept" />
              <InvitationResponseForm invitationId={invitation.invitation_id} response="decline" />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InvitationResponseForm({ invitationId, response }: { invitationId: string; response: "accept" | "decline" }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(respondToPartyInvitation, initialState);
  useEffect(() => {
    if (state.message) router.refresh();
  }, [router, state.message]);
  return (
    <form action={action} className="grid gap-1">
      <input name="invitationId" type="hidden" value={invitationId} />
      <input name="response" type="hidden" value={response} />
      <button
        className={buttonClass(response === "accept" ? "primary" : "secondary", "min-h-9 px-3 text-xs")}
        disabled={pending}
        type="submit"
      >
        {pending ? "กำลังทำรายการ" : response === "accept" ? "ยอมรับ" : "ปฏิเสธ"}
      </button>
      {state.error ? <span className="text-xs text-danger">{state.error}</span> : null}
      {state.message ? <span className="text-xs text-muted">{state.message}</span> : null}
    </form>
  );
}

function PartyInviteSearch({ partyId }: { partyId: string }) {
  const [state, action, pending] = useActionState<PartyPlayerSearchState, FormData>(searchPartyPlayersAction, {});

  return (
    <div className="grid gap-4">
      <form action={action} className="grid gap-3">
        <input name="partyId" type="hidden" value={partyId} />
        <Field
          hint="พิมพ์อย่างน้อย 2 ตัวอักษร ผลค้นหาจะแสดงเฉพาะชื่อผู้เล่น"
          hintId="party-player-search-hint"
          htmlFor="party-player-search"
          label="ค้นหาชื่อเพื่อน"
        >
          <input
            aria-describedby="party-player-search-hint"
            autoComplete="off"
            className={inputClass}
            defaultValue={state.query ?? ""}
            id="party-player-search"
            maxLength={40}
            minLength={2}
            name="query"
            placeholder="เช่น Newsnipy"
            required
            type="search"
          />
        </Field>
        {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
        <button className={buttonClass("secondary")} disabled={pending} type="submit">
          {pending ? "กำลังค้นหา..." : "ค้นหาผู้เล่น"}
        </button>
      </form>
      {state.query && !state.error && !state.players?.length ? <p className="text-sm text-muted">ไม่พบผู้เล่นที่เชิญได้</p> : null}
      <ul className="grid gap-2">
        {(state.players ?? []).map((player) => (
          <li className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-background/60 p-3" key={player.userId}>
            <div className="min-w-0">
              <p className="truncate font-semibold">{player.displayName}</p>
              <p className="mt-1 text-xs text-muted">{player.mainRole ? roleLabels[player.mainRole] ?? player.mainRole : "ยังไม่เลือกตำแหน่ง"}</p>
            </div>
            <InvitePlayerButton partyId={partyId} player={player} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function InvitePlayerButton({
  partyId,
  player,
}: {
  partyId: string;
  player: PartyPlayerOption;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(invitePlayerToParty, initialState);
  useEffect(() => {
    if (state.message) router.refresh();
  }, [router, state.message]);
  return (
    <form action={action} className="grid justify-items-end gap-1">
      <input name="partyId" type="hidden" value={partyId} />
      <input name="inviteeUserId" type="hidden" value={player.userId} />
      <button className={buttonClass("primary", "min-h-9 px-3 text-xs")} disabled={pending || Boolean(state.message)} type="submit">
        {pending ? "กำลังเชิญ" : state.message ? "ส่งแล้ว" : "เชิญ"}
      </button>
      {state.error ? <span className="text-right text-xs text-danger">{state.error}</span> : null}
    </form>
  );
}

function GamePartyCodeSettings({ partyId }: { partyId: string }) {
  const [saveState, saveAction, savePending] = useActionState(savePartyInvite, initialState);
  const [readState, readAction, readPending] = useActionState(readPartyInvite, initialState);
  const [clearState, clearAction, clearPending] = useActionState(clearPartyInvite, initialState);

  return (
    <div className="grid gap-4">
      <div>
        <h3 className="font-semibold">เลข Code Party ในเกม</h3>
        <p className="mt-1 text-sm leading-6 text-muted">ใช้เชิญสมาชิกเข้า VALORANT โดยตรง แยกจาก Team Party Code บน FindFive · ไม่บังคับ</p>
      </div>
      <form action={saveAction} className="grid gap-3">
        <input name="partyId" type="hidden" value={partyId} />
        <input name="valueType" type="hidden" value="PARTY_CODE" />
        <Field htmlFor="gamePartyCode" label="Game Party Code">
          <input
            autoComplete="off"
            className={`${inputClass} font-mono tracking-wider`}
            id="gamePartyCode"
            maxLength={32}
            minLength={4}
            name="invite"
            pattern="[A-Za-z0-9_-]{4,32}"
            placeholder="กรอก Code Party ในเกม"
          />
        </Field>
        {saveState.error || saveState.message ? <ActionMessage state={saveState} /> : null}
        <button className={buttonClass("secondary", "w-full sm:w-fit")} disabled={savePending} type="submit">
          {savePending ? "กำลังบันทึก" : "บันทึก Code Party ในเกม"}
        </button>
      </form>
      <div className="flex flex-wrap gap-2">
        <form action={readAction}>
          <input name="partyId" type="hidden" value={partyId} />
          <button className={buttonClass("secondary", "min-h-9 px-3 text-xs")} disabled={readPending} type="submit">
            {readPending ? "กำลังอ่าน" : "แสดง Code ที่บันทึก"}
          </button>
        </form>
        <form action={clearAction}>
          <input name="partyId" type="hidden" value={partyId} />
          <button className={buttonClass("secondary", "min-h-9 px-3 text-xs")} disabled={clearPending} type="submit">
            {clearPending ? "กำลังลบ" : "ลบ Code"}
          </button>
        </form>
      </div>
      {readState.invite ? <p className="break-all rounded-lg bg-background p-3 font-mono text-sm">{readState.invite}</p> : null}
      {readState.error || clearState.error || clearState.message ? <ActionMessage state={readState.error ? readState : clearState} /> : null}
    </div>
  );
}

function ActionMessage({ state }: { state: PartyActionState }) {
  if (state.error) return <Alert tone="danger">{state.error}</Alert>;
  if (state.message) return <Alert tone="success">{state.message}</Alert>;
  return null;
}

function CreatePartyForm() {
  const [state, action, pending] = useActionState(createParty, initialState);

  return (
    <form action={action} className="grid gap-3">
      <p className="text-sm leading-6 text-muted">
        สร้าง Party ส่วนตัวพร้อม Web Party Code สำหรับให้เพื่อนเข้าร่วม
      </p>
      <ActionMessage state={state} />
      <button aria-busy={pending} className={buttonClass("primary")} disabled={pending} type="submit">
        {pending ? "กำลังสร้าง Party" : "สร้าง Party"}
      </button>
    </form>
  );
}

function JoinPartyForm() {
  const [state, action, pending] = useActionState(joinParty, initialState);
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("code")?.trim().toUpperCase();
    if (value && /^[A-F0-9]{16}$/.test(value) && codeInput.current) {
      codeInput.current.value = value;
    }
  }, []);

  return (
    <form action={action} className="grid gap-4">
      <Field
        hint="รหัสเว็บไซต์ 16 ตัวอักษร ไม่ใช่ Riot Party Code"
        hintId="web-party-code-hint"
        htmlFor="webPartyCode"
        label="Web Party Code"
      >
        <input
          autoCapitalize="characters"
          autoComplete="off"
          className={`${inputClass} font-mono uppercase tracking-widest`}
          id="webPartyCode"
          maxLength={16}
          minLength={16}
          name="webPartyCode"
          pattern="[A-Fa-f0-9]{16}"
          required
          ref={codeInput}
        />
      </Field>
      <ActionMessage state={state} />
      <button aria-busy={pending} className={buttonClass("secondary")} disabled={pending} type="submit">
        {pending ? "กำลังเข้าร่วม" : "เข้าร่วม Party"}
      </button>
    </form>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState("");

  async function copyValue() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("คัดลอกแล้ว");
    } catch {
      setStatus("คัดลอกไม่สำเร็จ กรุณาเลือกข้อความแล้วคัดลอกด้วยตนเอง");
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button className={buttonClass("secondary", "min-h-9 px-3 text-xs")} onClick={copyValue} type="button">
        {label}
      </button>
      <span aria-live="polite" className="text-xs text-muted">{status}</span>
    </span>
  );
}

function CopyPartyLinkButton({ code }: { code: string }) {
  const [status, setStatus] = useState("");

  async function copyLink() {
    const link = new URL("/", window.location.origin);
    link.searchParams.set("code", code);
    try {
      await navigator.clipboard.writeText(link.toString());
      setStatus("คัดลอกลิงก์แล้ว");
    } catch {
      setStatus("คัดลอกไม่สำเร็จ กรุณาส่ง Web Party Code แทน");
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button className={buttonClass("secondary", "min-h-9 px-3 text-xs")} onClick={() => void copyLink()} type="button">
        คัดลอกลิงก์เข้าร่วม
      </button>
      <span aria-live="polite" className="text-xs text-muted">{status}</span>
    </span>
  );
}

function PartyRealtime({ partyId }: { partyId: string }) {
  const router = useRouter();
  const [connection, setConnection] = useState<"connecting" | "connected" | "disconnected">("connecting");

  useEffect(() => {
    const supabase = createClient();
    const refresh = () => router.refresh();
    const channel = supabase
      .channel(`party:${partyId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "parties", filter: `id=eq.${partyId}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "party_members", filter: `party_id=eq.${partyId}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "party_role_requirements", filter: `party_id=eq.${partyId}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "party_activity_logs", filter: `party_id=eq.${partyId}` }, refresh)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnection("connected");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnection("disconnected");
        } else {
          setConnection("connecting");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [partyId, router]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-muted" role="status">
        <span aria-hidden="true" className={`mr-2 inline-block size-2 rounded-full ${connection === "connected" ? "bg-success" : connection === "connecting" ? "bg-warning" : "bg-danger"}`} />
        {connection === "connected" ? "อัปเดต Party แบบ Realtime" : connection === "connecting" ? "กำลังเชื่อมต่อ Realtime" : "Realtime หลุด ข้อมูลอาจไม่ล่าสุด"}
      </p>
      <button className="text-xs font-semibold text-foreground underline underline-offset-4" onClick={() => router.refresh()} type="button">
        รีเฟรชข้อมูล
      </button>
    </div>
  );
}

function MemberControls({
  partyId,
  targetUserId,
  displayName,
}: {
  partyId: string;
  targetUserId: string;
  displayName: string;
}) {
  const [kickState, kickAction, kickPending] = useActionState(kickPartyMember, initialState);
  const [transferState, transferAction, transferPending] = useActionState(transferPartyLeader, initialState);

  function confirm(event: FormEvent<HTMLFormElement>, prompt: string) {
    if (!window.confirm(prompt)) event.preventDefault();
  }

  return (
    <div className="mt-3 grid gap-2">
      <form action={transferAction} onSubmit={(event) => confirm(event, `โอนตำแหน่งหัวหน้าให้ ${displayName}?`)}>
        <input name="partyId" type="hidden" value={partyId} />
        <input name="targetUserId" type="hidden" value={targetUserId} />
        <button className={buttonClass("secondary", "min-h-9 w-full px-3 text-xs")} disabled={transferPending} type="submit">
          {transferPending ? "กำลังโอน" : "โอนหัวหน้า"}
        </button>
      </form>
      <form action={kickAction} onSubmit={(event) => confirm(event, `นำ ${displayName} ออกจาก Party?`)}>
        <input name="partyId" type="hidden" value={partyId} />
        <input name="targetUserId" type="hidden" value={targetUserId} />
        <button className={buttonClass("secondary", "min-h-9 w-full border-danger/40 px-3 text-xs text-danger")} disabled={kickPending} type="submit">
          {kickPending ? "กำลังนำออก" : "นำออกจาก Party"}
        </button>
      </form>
      <ActionMessage state={transferState.error ? transferState : kickState} />
    </div>
  );
}

function RoleCompositionEditor({ party, idPrefix = "party-role" }: { party: PartyRoomView; idPrefix?: string }) {
  const [state, action, pending] = useActionState(updatePartyRoles, initialState);
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(roleOptions.map(([id]) => [id, party.requirements.find((role) => role.roleId === id)?.count ?? 0])),
  );
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);

  return (
    <form action={action} className="grid gap-4">
      <input name="partyId" type="hidden" value={party.id} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {roleOptions.map(([id, label]) => (
          <label className="grid gap-2 text-sm" htmlFor={`${idPrefix}-${id}`} key={id}>
            <span>{label}</span>
            <input
              className={inputClass}
              id={`${idPrefix}-${id}`}
              max={5}
              min={0}
              name={id}
              onChange={(event) => setCounts((current) => ({ ...current, [id]: Number(event.target.value) }))}
              type="number"
              value={counts[id]}
            />
          </label>
        ))}
      </div>
      <p className={`text-sm ${total === 5 ? "text-muted" : "text-warning"}`} aria-live="polite">
        รวม {total}/5 — ต้องรวมกันเท่ากับ 5
      </p>
      <ActionMessage state={state} />
      <button aria-busy={pending} className={buttonClass("secondary", "w-full sm:w-auto")} disabled={pending || total !== 5} type="submit">
        {pending ? "กำลังบันทึก" : "บันทึก Role Composition"}
      </button>
    </form>
  );
}

function PartyRoom({ party, profile, userId }: { party: PartyRoomView; profile: ProfileData; userId: string }) {
  const [leaveState, leaveAction, leavePending] = useActionState(leaveParty, initialState);
  const [closeState, closeAction, closePending] = useActionState(closeParty, initialState);
  const isLeader = party.leaderId === userId;
  const leaderName = party.members.find((member) => member.isLeader)?.displayName ?? "หัวหน้า Party";
  const teammates = party.members.filter((member) => member.userId !== userId);
  const profileValues: ProfileFormValues = {
    mainRole: profile.mainRole,
    secondaryRole: profile.secondaryRole,
    tertiaryRole: profile.tertiaryRole,
    rankTier: profile.rankTier,
    kda: profile.kda,
  };

  return (
    <>
      <SiteHeader />

      <main className="mx-auto grid min-h-[calc(100dvh-4rem)] w-full max-w-6xl content-center gap-6 px-4 py-8 sm:px-6" id="main">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="sm:text-left">
            <p className="text-xs font-bold tracking-[0.2em] text-accent">YOUR SQUAD · PARTY CENTER</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">พร้อมลุยไปด้วยกัน?</h1>
            <p className="mt-2 text-sm text-muted">หัวหน้า Party: {leaderName}</p>
          </div>
          <span className="w-fit rounded-full border border-success/20 bg-success-soft/60 px-3 py-1.5 text-xs font-bold text-success">
            {party.status === "FULL" ? "ครบ 5 คน" : "เปิดรับสมาชิก"} · {party.members.length}/{party.maxMembers}
          </span>
        </div>

        <PartyRealtime partyId={party.id} />
        <section aria-label="โปรไฟล์ผู้เล่น" className="mx-auto w-full max-w-xl rounded-2xl border border-white/10 bg-gradient-to-br from-surface-raised to-surface p-5 shadow-[0_24px_70px_-42px_rgba(0,0,0,0.9)] sm:p-6">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold sm:text-2xl">{profile.displayName}</h2>
            <a aria-label="แก้ไขโปรไฟล์" className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-muted transition-colors hover:border-accent/40 hover:text-accent" href="#edit-profile-modal">
              <span aria-hidden="true">⚙</span>
            </a>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-4">
            <div className="rounded-xl bg-background/55 p-3">
              <span className="block text-[10px] font-semibold tracking-wider text-muted">RANK</span>
              <span className="mt-1 block text-sm font-semibold">{profile.rankTier || "ยังไม่ระบุ"}</span>
              {profile.rr !== null ? <span className="text-xs text-muted">{profile.rr} RR</span> : null}
            </div>
            <div className="rounded-xl bg-background/55 p-3">
              <span className="block text-[10px] font-semibold tracking-wider text-muted">MAIN ROLE · KDA</span>
              <span className="mt-1 block text-sm font-semibold">{roleLabels[profile.mainRole] ?? "ยังไม่ระบุ"}</span>
              <span className="text-xs text-muted">{regionLabels[profile.region] ?? profile.region} · KDA {profile.kda || "—"}</span>
            </div>
          </div>
        </section>

        <section aria-label="สมาชิกทีม" className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {[0, 1, 2, 3].map((slot) => {
            const member = teammates[slot];
            return member ? (
              <article className="grid min-h-40 content-center justify-items-center gap-2 rounded-2xl border border-white/10 bg-gradient-to-br from-surface-raised to-surface p-4 text-center" key={member.userId}>
                <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-accent-soft text-lg font-bold text-accent">{member.displayName.slice(0, 1).toUpperCase()}</span>
                <p className="max-w-full truncate font-semibold">{member.displayName}</p>
                <p className="text-xs text-muted">{member.mainRole ? roleLabels[member.mainRole] : "ผู้เล่นในทีม"}</p>
                {isLeader ? <MemberControls partyId={party.id} targetUserId={member.userId} displayName={member.displayName} /> : null}
              </article>
            ) : (
              <a
                aria-label={`เชิญเพื่อนเข้าร่วมช่อง ${slot + 1}`}
                aria-disabled={!isLeader || party.status === "FULL"}
                className={`group grid min-h-40 place-items-center rounded-2xl border border-dashed border-white/15 bg-gradient-to-br from-surface-raised/90 to-surface/70 transition-colors hover:border-accent/40 ${!isLeader || party.status === "FULL" ? "pointer-events-none opacity-50" : ""}`}
                href={isLeader && party.status !== "FULL" ? "#invite-friends-modal" : undefined}
                key={`open-${slot}`}
              >
                <span className="text-center">
                  <span aria-hidden="true" className="mx-auto grid size-11 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-2xl font-light text-accent">+</span>
                  <span className="mt-3 block text-[10px] font-bold tracking-[0.18em] text-muted">OPEN SLOT {slot + 1}</span>
                </span>
              </a>
            );
          })}
        </section>

        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <a className={buttonClass("secondary", "min-h-12 px-8")} href="#party-settings-modal">Party setting</a>
        </div>
        <InlineFindTeam />

        <details className="rounded-2xl border border-white/10 bg-surface/40 p-4">
          <summary className="cursor-pointer font-semibold">รายละเอียดสมาชิกและการจัดการ Party</summary>
          <section className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
          <article className="grid content-start gap-5 rounded-2xl border border-white/10 bg-gradient-to-br from-surface to-background/80 p-5 sm:p-6">
            <div>
              <p className="text-[10px] font-bold tracking-[0.18em] text-accent">INVITE YOUR FRIENDS</p>
              <p className="mt-2 text-sm text-muted">Web Party Code</p>
              <p className="mt-2 break-all font-mono text-2xl font-bold tracking-[0.16em] sm:text-3xl">{party.webPartyCode}</p>
              <p className="mt-2 text-sm text-muted">ใช้รหัสนี้เข้าร่วมบน FindFive เท่านั้น ไม่ใช่ Riot Party Code</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <CopyButton label="คัดลอก Web Party Code" value={party.webPartyCode} />
                <CopyPartyLinkButton code={party.webPartyCode} />
              </div>
            </div>
            <div className="border-t border-line pt-5">
              <h2 className="text-lg font-semibold">สมาชิก ({party.members.length}/{party.maxMembers})</h2>
              <ul className="mt-3 grid gap-3">
                {party.members.map((member) => (
                  <li className="grid gap-3 rounded-xl border border-white/[0.08] bg-background/70 p-4 sm:grid-cols-[1fr_auto]" key={member.userId}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-all font-semibold">{member.displayName}</p>
                        {member.isLeader ? <span className="rounded-full bg-accent-strong/20 px-2 py-0.5 text-xs text-accent">LEADER</span> : null}
                      </div>
                      <p className="mt-2 text-xs text-muted">
                        Main: {member.mainRole ? roleLabels[member.mainRole] : "ยังไม่เลือก"}
                        {" · "}
                        Secondary: {member.secondaryRole ? roleLabels[member.secondaryRole] : "ยังไม่เลือก"}
                      </p>
                    </div>
                    {isLeader && !member.isLeader ? (
                      <MemberControls partyId={party.id} targetUserId={member.userId} displayName={member.displayName} />
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
            {isLeader ? (
              <div className="grid gap-3 border-t border-line pt-5">
                <h2 className="text-lg font-semibold">จัดการ Party</h2>
                <form action={closeAction} onSubmit={(event) => {
                  if (!window.confirm("ปิด Party และนำสมาชิกทั้งหมดออกจากห้องใช่หรือไม่?")) event.preventDefault();
                }}>
                  <input name="partyId" type="hidden" value={party.id} />
                  <button className={buttonClass("secondary", "border-danger/40 text-danger")} disabled={closePending} type="submit">
                    {closePending ? "กำลังปิด Party" : "ปิด Party"}
                  </button>
                  <div className="mt-2"><ActionMessage state={closeState} /></div>
                </form>
              </div>
            ) : null}
            <div className="border-t border-line pt-5">
              <ActionMessage state={leaveState} />
              <form action={leaveAction} className="mt-3" onSubmit={(event) => {
                if (!window.confirm(isLeader && party.members.length > 1
                  ? "ออกจาก Party และโอนหัวหน้าให้สมาชิกที่อยู่นานที่สุดใช่หรือไม่?"
                  : "ออกจาก Party ใช่หรือไม่?")) event.preventDefault();
              }}>
                <input name="partyId" type="hidden" value={party.id} />
                <button className={buttonClass("secondary")} disabled={leavePending} type="submit">
                  {leavePending ? "กำลังออกจาก Party" : "ออกจาก Party"}
                </button>
              </form>
            </div>
          </article>

          <div className="grid content-start gap-4">
            <article className="grid gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-surface to-background/80 p-5 sm:p-6">
              <div>
                <p className="text-sm font-medium text-accent">ROLE COMPOSITION</p>
                <h2 className="mt-1 text-lg font-semibold">ความต้องการของ Party</h2>
              </div>
              <ul className="grid grid-cols-2 gap-2">
                {roleOptions.map(([id, label]) => (
                  <li className="rounded-xl border border-white/[0.08] bg-background/70 p-3" key={id}>
                    <span className="block text-xs text-muted">{label}</span>
                    <strong className="mt-1 block text-xl">{party.requirements.find((role) => role.roleId === id)?.count ?? 0}</strong>
                  </li>
                ))}
              </ul>
              <p className="text-xs leading-5 text-muted">เป็นจำนวน Role ที่ Party ต้องการในอนาคต ไม่ใช่การกำหนด Role ให้สมาชิก</p>
              {isLeader ? <RoleCompositionEditor party={party} /> : null}
            </article>

            <article className="grid gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-surface to-background/80 p-5 sm:p-6">
              <div>
                <p className="text-sm font-medium text-accent">RIOT SIGN ON · FUTURE</p>
                <h2 className="mt-1 text-lg font-semibold">ยังไม่ต้องใช้ Riot Invite</h2>
              </div>
              <p className="text-sm leading-6 text-muted">
                ตอนนี้ใช้ Web Party Code หรือลิงก์ FindFive เพื่อรวมทีม และเข้าคิวจับคู่ได้ทันที ระบบเชื่อมบัญชี Riot จะเพิ่มภายหลัง
              </p>
            </article>
          </div>
          </section>
        </details>
        <SiteFooter />
      </main>
      <AnchorModal id="edit-profile-modal" title="Edit Profile">
        <ProfileForm initialValues={profileValues} />
      </AnchorModal>
      <AnchorModal id="invite-friends-modal" title="เชิญเพื่อนเข้าทีม">
        <PartyInviteSearch partyId={party.id} />
      </AnchorModal>
      <AnchorModal id="party-settings-modal" title="Party setting">
        <div className="grid gap-6">
          <section className="grid gap-3">
            <div>
              <h3 className="font-semibold">Team Party Code · FindFive</h3>
              <p className="mt-1 text-sm text-muted">รหัสเชิญเพื่อนให้เข้าทีมบนเว็บไซต์</p>
            </div>
            <p className="break-all rounded-xl bg-background p-3 font-mono text-lg font-bold tracking-widest">{party.webPartyCode}</p>
            <div className="flex flex-wrap gap-2">
              <CopyButton label="คัดลอก Team Party Code" value={party.webPartyCode} />
              <CopyPartyLinkButton code={party.webPartyCode} />
            </div>
          </section>
          <div className="border-t border-line pt-5">
            {isLeader ? <GamePartyCodeSettings partyId={party.id} /> : <p className="text-sm text-muted">เฉพาะหัวหน้าทีมเท่านั้นที่แก้ไข Game Party Code ได้</p>}
          </div>
          <div className="border-t border-line pt-5">
            <h3 className="mb-3 font-semibold">Role Composition</h3>
            {isLeader ? <RoleCompositionEditor idPrefix="party-settings-role" party={party} /> : <p className="text-sm text-muted">ดูความต้องการ Role ได้ในรายละเอียด Party</p>}
          </div>
          <div className="border-t border-line pt-5">
            {isLeader ? (
              <form action={closeAction} onSubmit={(event) => {
                if (!window.confirm("ปิด Party และนำสมาชิกทั้งหมดออกจากห้องใช่หรือไม่?")) event.preventDefault();
              }}>
                <input name="partyId" type="hidden" value={party.id} />
                <button className={buttonClass("secondary", "border-danger/40 text-danger")} disabled={closePending} type="submit">
                  {closePending ? "กำลังปิด Party" : "ปิด Party"}
                </button>
              </form>
            ) : null}
            <ActionMessage state={leaveState} />
            <form action={leaveAction} className="mt-3" onSubmit={(event) => {
              if (!window.confirm(isLeader && party.members.length > 1
                ? "ออกจาก Party และโอนหัวหน้าให้สมาชิกที่อยู่นานที่สุดใช่หรือไม่?"
                : "ออกจาก Party ใช่หรือไม่?")) event.preventDefault();
            }}>
              <input name="partyId" type="hidden" value={party.id} />
              <button className={buttonClass("secondary")} disabled={leavePending} type="submit">
                {leavePending ? "กำลังออกจาก Party" : "ออกจาก Party"}
              </button>
            </form>
          </div>
        </div>
      </AnchorModal>
    </>
  );
}
