create table public.party_invitations (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties (id) on delete cascade,
  invited_user_id uuid not null references public.users (id) on delete cascade,
  invited_by_user_id uuid not null references public.users (id) on delete restrict,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create unique index party_invitations_pending_unique_idx
  on public.party_invitations (party_id, invited_user_id)
  where status = 'PENDING';
create index party_invitations_inbox_idx
  on public.party_invitations (invited_user_id, created_at desc)
  where status = 'PENDING';

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'party_invitations'
    ) then
    alter publication supabase_realtime add table public.party_invitations;
  end if;
end;
$$;

alter table public.party_invitations enable row level security;
revoke all on public.party_invitations from public, anon, authenticated;

create policy "Players can read their own party invitations"
  on public.party_invitations for select to authenticated
  using (invited_user_id = (select auth.uid()));
grant select on public.party_invitations to authenticated;

create function public.search_party_invitable_players(p_party_id uuid, p_query text)
returns table (user_id uuid, display_name text, main_role text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  normalized_query text := lower(trim(coalesce(p_query, '')));
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if char_length(normalized_query) < 2 or char_length(normalized_query) > 40 then
    raise exception using errcode = 'P0001', message = 'INVALID_SEARCH';
  end if;
  if not exists (
    select 1
    from public.parties party
    join public.party_members member on member.party_id = party.id
    where party.id = p_party_id
      and party.leader_id = current_user_id
      and party.status = 'OPEN'
      and member.user_id = current_user_id
      and member.membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'NOT_PARTY_LEADER';
  end if;

  return query
    select profile.user_id, profile.display_name, role.role_id
    from public.player_profiles profile
    left join lateral (
      select preference.role_id
      from public.player_role_preferences preference
      where preference.user_id = profile.user_id
        and preference.preference_order = 1
      limit 1
    ) role on true
    where profile.user_id <> current_user_id
      and position(normalized_query in lower(profile.display_name)) > 0
      and not exists (
        select 1 from public.party_members member
        where member.user_id = profile.user_id
          and member.membership_status = 'ACTIVE'
      )
      and not exists (
        select 1 from public.party_invitations invitation
        where invitation.party_id = p_party_id
          and invitation.invited_user_id = profile.user_id
          and invitation.status = 'PENDING'
      )
    order by profile.display_name
    limit 10;
end;
$$;

create function public.invite_player_to_party(p_party_id uuid, p_invitee_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_party public.parties%rowtype;
  active_count integer;
  invitation_id uuid;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  select * into target_party
  from public.parties
  where id = p_party_id
  for update;
  if not found or target_party.leader_id <> current_user_id or target_party.status <> 'OPEN'
    or not exists (
      select 1 from public.party_members member
      where member.party_id = p_party_id
        and member.user_id = current_user_id
        and member.membership_status = 'ACTIVE'
    ) then
    raise exception using errcode = 'P0001', message = 'NOT_PARTY_LEADER';
  end if;
  if p_invitee_user_id is null or p_invitee_user_id = current_user_id then
    raise exception using errcode = 'P0001', message = 'INVALID_INVITEE';
  end if;
  if not exists (
    select 1 from public.player_profiles profile
    where profile.user_id = p_invitee_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'PLAYER_NOT_FOUND';
  end if;
  if exists (
    select 1 from public.party_members member
    where member.user_id = p_invitee_user_id and member.membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'PLAYER_ALREADY_IN_PARTY';
  end if;
  select count(*) into active_count
  from public.party_members member
  where member.party_id = p_party_id and member.membership_status = 'ACTIVE';
  if active_count >= target_party.max_members then
    raise exception using errcode = 'P0001', message = 'PARTY_FULL';
  end if;

  insert into public.party_invitations (party_id, invited_user_id, invited_by_user_id)
  values (p_party_id, p_invitee_user_id, current_user_id)
  returning id into invitation_id;
  return invitation_id;
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'INVITATION_ALREADY_SENT';
end;
$$;

create function public.get_my_party_invitations()
returns table (
  invitation_id uuid,
  party_id uuid,
  inviter_name text,
  created_at timestamptz,
  member_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select invitation.id, invitation.party_id, profile.display_name,
    invitation.created_at,
    (select count(*) from public.party_members member
     where member.party_id = invitation.party_id and member.membership_status = 'ACTIVE')
  from public.party_invitations invitation
  join public.player_profiles profile on profile.user_id = invitation.invited_by_user_id
  join public.parties party on party.id = invitation.party_id
  where invitation.invited_user_id = (select auth.uid())
    and invitation.status = 'PENDING'
    and party.status = 'OPEN'
  order by invitation.created_at desc
  limit 20;
$$;

create function public.respond_to_party_invitation(p_invitation_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  invitation public.party_invitations%rowtype;
  target_party public.parties%rowtype;
  active_count integer;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_accept is null then
    raise exception using errcode = 'P0001', message = 'INVALID_INVITATION_RESPONSE';
  end if;
  select * into invitation
  from public.party_invitations
  where id = p_invitation_id and invited_user_id = current_user_id
  for update;
  if not found or invitation.status <> 'PENDING' then
    raise exception using errcode = 'P0001', message = 'INVITATION_NOT_FOUND';
  end if;

  if not p_accept then
    update public.party_invitations
    set status = 'DECLINED', responded_at = now()
    where id = invitation.id;
    return jsonb_build_object('status', 'DECLINED');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(current_user_id::text, 0)
  );
  if exists (
    select 1 from public.party_members member
    where member.user_id = current_user_id and member.membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'ALREADY_IN_PARTY';
  end if;

  select * into target_party
  from public.parties
  where id = invitation.party_id
  for update;
  if not found or target_party.status <> 'OPEN' then
    raise exception using errcode = 'P0001', message = 'PARTY_CLOSED';
  end if;
  select count(*) into active_count
  from public.party_members member
  where member.party_id = target_party.id and member.membership_status = 'ACTIVE';
  if active_count >= target_party.max_members then
    update public.parties set status = 'FULL', updated_at = now()
    where id = target_party.id;
    raise exception using errcode = 'P0001', message = 'PARTY_FULL';
  end if;

  insert into public.party_members (party_id, user_id)
  values (target_party.id, current_user_id);
  update public.party_invitations
  set status = 'ACCEPTED', responded_at = now()
  where id = invitation.id;
  update public.parties
  set status = case when active_count + 1 >= max_members then 'FULL' else 'OPEN' end,
      updated_at = now()
  where id = target_party.id;
  insert into public.party_activity_logs (party_id, actor_user_id, target_user_id, action)
  values (target_party.id, current_user_id, current_user_id, 'MEMBER_JOINED');

  if active_count + 1 >= target_party.max_members then
    update public.party_invitations
    set status = 'CANCELLED', responded_at = now()
    where party_id = target_party.id and status = 'PENDING';
  end if;
  return jsonb_build_object('status', 'ACCEPTED', 'partyId', target_party.id);
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'ALREADY_IN_PARTY';
end;
$$;

revoke all on function public.search_party_invitable_players(uuid, text) from public, anon;
revoke all on function public.invite_player_to_party(uuid, uuid) from public, anon;
revoke all on function public.get_my_party_invitations() from public, anon;
revoke all on function public.respond_to_party_invitation(uuid, boolean) from public, anon;
grant execute on function public.search_party_invitable_players(uuid, text) to authenticated;
grant execute on function public.invite_player_to_party(uuid, uuid) to authenticated;
grant execute on function public.get_my_party_invitations() to authenticated;
grant execute on function public.respond_to_party_invitation(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
