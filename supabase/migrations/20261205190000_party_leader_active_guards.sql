create or replace function public.kick_party_member(p_party_id uuid, p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_party public.parties%rowtype;
  active_count integer;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  select * into target_party from public.parties where id = p_party_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_FOUND';
  end if;
  if target_party.status not in ('OPEN', 'FULL') then
    raise exception using errcode = 'P0001', message = 'PARTY_CLOSED';
  end if;
  if target_party.leader_id <> current_user_id or not exists (
    select 1 from public.party_members
    where party_id = p_party_id and user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'NOT_LEADER';
  end if;
  if p_target_user_id = current_user_id then
    raise exception using errcode = 'P0001', message = 'CANNOT_KICK_SELF';
  end if;

  update public.party_members
  set membership_status = 'KICKED', left_at = now()
  where party_id = p_party_id and user_id = p_target_user_id and membership_status = 'ACTIVE';
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_A_MEMBER';
  end if;

  select count(*) into active_count
  from public.party_members where party_id = p_party_id and membership_status = 'ACTIVE';
  update public.parties
  set status = case when status = 'FULL' and active_count < max_members then 'OPEN' else status end,
      updated_at = now()
  where id = p_party_id;

  insert into public.party_activity_logs (party_id, actor_user_id, action, target_user_id)
  values (p_party_id, current_user_id, 'MEMBER_KICKED', p_target_user_id);
end;
$$;

create or replace function public.transfer_party_leader(p_party_id uuid, p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_party public.parties%rowtype;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  select * into target_party from public.parties where id = p_party_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_FOUND';
  end if;
  if target_party.status not in ('OPEN', 'FULL') then
    raise exception using errcode = 'P0001', message = 'PARTY_CLOSED';
  end if;
  if target_party.leader_id <> current_user_id or not exists (
    select 1 from public.party_members
    where party_id = p_party_id and user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'NOT_LEADER';
  end if;
  if p_target_user_id = current_user_id or not exists (
    select 1 from public.party_members
    where party_id = p_party_id and user_id = p_target_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'INVALID_LEADER_TARGET';
  end if;

  update public.parties set leader_id = p_target_user_id, updated_at = now()
  where id = p_party_id;
  insert into public.party_activity_logs (party_id, actor_user_id, action, target_user_id)
  values (p_party_id, current_user_id, 'LEADER_TRANSFERRED', p_target_user_id);
end;
$$;

create or replace function public.update_party_role_requirements(
  p_party_id uuid,
  p_duelist smallint,
  p_controller smallint,
  p_initiator smallint,
  p_sentinel smallint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_party public.parties%rowtype;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  select * into target_party from public.parties where id = p_party_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_FOUND';
  end if;
  if target_party.status not in ('OPEN', 'FULL') then
    raise exception using errcode = 'P0001', message = 'PARTY_CLOSED';
  end if;
  if target_party.leader_id <> current_user_id or not exists (
    select 1 from public.party_members
    where party_id = p_party_id and user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'NOT_LEADER';
  end if;
  if p_duelist not between 0 and 5
    or p_controller not between 0 and 5
    or p_initiator not between 0 and 5
    or p_sentinel not between 0 and 5
    or p_duelist + p_controller + p_initiator + p_sentinel <> 5 then
    raise exception using errcode = 'P0001', message = 'INVALID_ROLE_TOTAL';
  end if;

  update public.party_role_requirements
  set required_count = case role_id
      when 'duelist' then p_duelist
      when 'controller' then p_controller
      when 'initiator' then p_initiator
      when 'sentinel' then p_sentinel
    end,
    updated_at = now()
  where party_id = p_party_id;
  update public.parties set updated_at = now() where id = p_party_id;
  insert into public.party_activity_logs (party_id, actor_user_id, action)
  values (p_party_id, current_user_id, 'ROLE_REQUIREMENTS_UPDATED');
end;
$$;

create or replace function public.clear_party_invite(p_party_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_party public.parties%rowtype;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  select * into target_party
  from public.parties
  where id = p_party_id and leader_id = current_user_id
  for update;
  if not found then
    if exists (select 1 from public.parties where id = p_party_id) then
      raise exception using errcode = 'P0001', message = 'NOT_LEADER';
    end if;
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_FOUND';
  end if;
  if target_party.status not in ('OPEN', 'FULL') or not exists (
    select 1 from public.party_members
    where party_id = p_party_id and user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'PARTY_CLOSED';
  end if;

  delete from public.party_invite_secrets where party_id = p_party_id;
  update public.parties set updated_at = now() where id = p_party_id;
  insert into public.party_activity_logs (party_id, actor_user_id, action)
  values (p_party_id, current_user_id, 'INVITE_UPDATED');
end;
$$;

create or replace function public.close_party(p_party_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_party public.parties%rowtype;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  select * into target_party
  from public.parties
  where id = p_party_id and leader_id = current_user_id
  for update;
  if not found then
    if exists (select 1 from public.parties where id = p_party_id) then
      raise exception using errcode = 'P0001', message = 'NOT_LEADER';
    end if;
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_FOUND';
  end if;
  if target_party.status not in ('OPEN', 'FULL') or not exists (
    select 1 from public.party_members
    where party_id = p_party_id and user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'PARTY_CLOSED';
  end if;

  update public.parties
  set status = 'CLOSED', closed_at = now(), updated_at = now()
  where id = p_party_id;
  update public.party_members
  set membership_status = 'LEFT', left_at = now()
  where party_id = p_party_id and membership_status = 'ACTIVE';
  delete from public.party_invite_secrets where party_id = p_party_id;
  insert into public.party_activity_logs (party_id, actor_user_id, action)
  values (p_party_id, current_user_id, 'PARTY_CLOSED');
end;
$$;

revoke all on table public.parties, public.party_members,
  public.party_role_requirements, public.party_invite_secrets,
  public.party_activity_logs, public.party_join_attempts
  from public, anon, authenticated;

grant select on public.parties, public.party_members,
  public.party_role_requirements, public.party_activity_logs to authenticated;
