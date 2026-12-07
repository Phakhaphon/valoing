import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { PartyCenter } from "@/components/party/party-center";
import { StatusScreen } from "@/components/status-screen";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { PartyMemberView, PartyRoomView } from "@/lib/party/types";

type RoleRow = { role_id: string; preference_order: number };
type InvitationRow = {
  invitation_id: string;
  party_id: string;
  inviter_name: string;
  created_at: string;
  member_count: number;
};

export default function HomePage() {
  if (!hasSupabaseEnv()) {
    return (
      <StatusScreen eyebrow="ต้องตั้งค่า Supabase" title="เชื่อมต่อฐานข้อมูลก่อนเริ่ม">
        <p>ตั้งค่า Project URL และ Publishable Key แล้วลองอีกครั้ง</p>
      </StatusScreen>
    );
  }
  if (process.env.NODE_ENV !== "development") {
    return (
      <StatusScreen eyebrow="ใช้ได้เฉพาะตอนพัฒนา" title="Party Center สำหรับทดสอบ">
        <p>Development Authentication ถูกปิดในโหมดใช้งานจริง</p>
      </StatusScreen>
    );
  }
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center px-4" role="status">กำลังโหลด Party Center...</main>}>
      <PartyContent />
    </Suspense>
  );
}

async function PartyContent() {
  await io();

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const [membershipResult, profileResult, rolesResult, rankResult, skillResult] = await Promise.all([
    supabase.from("party_members")
      .select("party_id")
      .eq("user_id", user.id)
      .eq("membership_status", "ACTIVE")
      .maybeSingle(),
    supabase.from("player_profiles").select("display_name, region").eq("user_id", user.id).maybeSingle(),
    supabase.from("player_role_preferences").select("role_id, preference_order").eq("user_id", user.id).order("preference_order"),
    supabase.from("player_rank_snapshots").select("rank_tier, rr").eq("user_id", user.id).order("recorded_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("player_skill_snapshots").select("kad_ratio").eq("user_id", user.id).not("kad_ratio", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const profileError = membershipResult.error ?? profileResult.error ?? rolesResult.error ?? rankResult.error ?? skillResult.error;
  if (profileError) throw new Error(`โหลดข้อมูล Party Center ไม่สำเร็จ: ${profileError.message}`);

  const profileRow = profileResult.data;
  const roleRows = (rolesResult.data ?? []) as RoleRow[];
  const roleByOrder = (order: number) => roleRows.find((role) => role.preference_order === order)?.role_id ?? "";
  const profile = {
    displayName: profileRow?.display_name
      ?? (typeof user.user_metadata?.display_name === "string" ? user.user_metadata.display_name : user.email?.split("@")[0] ?? "Player"),
    region: profileRow?.region ?? "AP",
    mainRole: roleByOrder(1),
    secondaryRole: roleByOrder(2),
    tertiaryRole: roleByOrder(3),
    rankTier: rankResult.data?.rank_tier ?? "",
    rr: rankResult.data?.rr ?? null,
    kda: skillResult.data?.kad_ratio == null ? "" : Number(skillResult.data.kad_ratio).toFixed(2),
  };

  let party: PartyRoomView | null = null;
  if (membershipResult.data) {
    const partyId = membershipResult.data.party_id;
    const [partyResult, membersResult, requirementsResult] = await Promise.all([
      supabase.from("parties")
        .select("id, web_party_code, leader_id, status, updated_at, max_members")
        .eq("id", partyId)
        .single(),
      supabase.from("party_members")
        .select("user_id, joined_at")
        .eq("party_id", partyId)
        .eq("membership_status", "ACTIVE")
        .order("joined_at"),
      supabase.from("party_role_requirements").select("role_id, required_count").eq("party_id", partyId),
    ]);
    const partyError = partyResult.error ?? membersResult.error ?? requirementsResult.error;
    if (partyError) throw new Error(`โหลดข้อมูล Party ไม่สำเร็จ: ${partyError.message}`);
    const partyRow = partyResult.data;
    if (!partyRow) throw new Error("ไม่พบ Party ที่คุณเป็นสมาชิก");
    const memberRows = membersResult.data ?? [];
    const memberIds = memberRows.map((member) => member.user_id);
    const [profilesResult, memberRolesResult] = await Promise.all([
      supabase.from("player_profiles").select("user_id, display_name").in("user_id", memberIds),
      supabase.from("player_role_preferences").select("user_id, role_id, preference_order").in("user_id", memberIds).order("preference_order"),
    ]);
    const memberError = profilesResult.error ?? memberRolesResult.error;
    if (memberError) throw new Error(`โหลดสมาชิก Party ไม่สำเร็จ: ${memberError.message}`);

    const names = new Map((profilesResult.data ?? []).map((row) => [row.user_id, row.display_name]));
    const rolesByUser = new Map<string, string[]>();
    for (const role of memberRolesResult.data ?? []) {
      const current = rolesByUser.get(role.user_id) ?? [];
      current[role.preference_order - 1] = role.role_id;
      rolesByUser.set(role.user_id, current);
    }
    const members: PartyMemberView[] = memberRows.map((member) => {
      const roles = rolesByUser.get(member.user_id) ?? [];
      return {
        userId: member.user_id,
        displayName: names.get(member.user_id) ?? "ผู้เล่น",
        joinedAt: member.joined_at,
        isLeader: partyRow.leader_id === member.user_id,
        mainRole: roles[0] ?? null,
        secondaryRole: roles[1] ?? null,
      };
    });
    party = {
      id: partyRow.id,
      webPartyCode: partyRow.web_party_code,
      status: partyRow.status as PartyRoomView["status"],
      leaderId: partyRow.leader_id,
      updatedAt: partyRow.updated_at,
      maxMembers: partyRow.max_members,
      members,
      requirements: (requirementsResult.data ?? []).map((requirement) => ({
        roleId: requirement.role_id,
        count: requirement.required_count,
      })),
    };
  }

  let invitations: InvitationRow[] = [];
  let invitationError: string | null = null;
  if (!party) {
    const { data, error } = await supabase.rpc("get_my_party_invitations");
    if (error?.code === "PGRST202") {
      invitationError = "ระบบค้นหาและเชิญเพื่อนยังไม่เปิดใช้งาน กรุณา apply migration 20261207160000_party_friend_invitations.sql";
    } else if (error) {
      throw new Error(`โหลดคำเชิญ Party ไม่สำเร็จ: ${error.message}`);
    }
    invitations = (data ?? []) as InvitationRow[];
  }

  return <PartyCenter initialParty={party} initialProfile={profile} invitations={invitations} invitationError={invitationError} userId={user.id} />;
}
