create table public.parties (
  id uuid primary key default gen_random_uuid(),
  web_party_code text not null unique check (web_party_code ~ '^[A-F0-9]{16}$'),
  leader_id uuid not null references public.users (id) on delete restrict,
  status text not null default 'OPEN' check (status in ('OPEN', 'FULL', 'CLOSED', 'CANCELLED')),
  max_members smallint not null default 5 check (max_members = 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

create index parties_status_created_idx on public.parties (status, created_at desc);

create table public.party_members (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  membership_status text not null default 'ACTIVE'
    check (membership_status in ('ACTIVE', 'LEFT', 'KICKED')),
  check (
    (membership_status = 'ACTIVE' and left_at is null)
    or (membership_status in ('LEFT', 'KICKED') and left_at is not null)
  )
);

create unique index party_members_one_active_user_idx
  on public.party_members (user_id) where membership_status = 'ACTIVE';
create unique index party_members_one_active_party_user_idx
  on public.party_members (party_id, user_id) where membership_status = 'ACTIVE';
create index party_members_party_active_idx
  on public.party_members (party_id, joined_at) where membership_status = 'ACTIVE';

create table public.party_role_requirements (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties (id) on delete cascade,
  role_id text not null references public.roles (id),
  required_count smallint not null check (required_count between 0 and 5),
  updated_at timestamptz not null default now(),
  unique (party_id, role_id)
);

create table public.party_invite_secrets (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null unique references public.parties (id) on delete cascade,
  created_by uuid not null references public.users (id) on delete restrict,
  encrypted_value text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.party_activity_logs (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties (id) on delete cascade,
  actor_user_id uuid references public.users (id) on delete set null,
  action text not null check (
    action in (
      'PARTY_CREATED',
      'MEMBER_JOINED',
      'MEMBER_LEFT',
      'MEMBER_KICKED',
      'LEADER_TRANSFERRED',
      'ROLE_REQUIREMENTS_UPDATED',
      'INVITE_UPDATED',
      'PARTY_CLOSED'
    )
  ),
  target_user_id uuid references public.users (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index party_activity_logs_party_created_idx
  on public.party_activity_logs (party_id, created_at desc);

create table public.party_join_attempts (
  user_id uuid not null references public.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create index party_join_attempts_user_time_idx
  on public.party_join_attempts (user_id, attempted_at desc);

create function public.is_active_party_member(p_party_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.party_members member
    where member.party_id = p_party_id
      and member.user_id = (select auth.uid())
      and member.membership_status = 'ACTIVE'
  );
$$;

revoke all on function public.is_active_party_member(uuid) from public, anon;
grant execute on function public.is_active_party_member(uuid) to authenticated;

create function public.create_party()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  new_party_id uuid;
  new_party_code text;
  attempt integer;
  failed_constraint text;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if exists (
    select 1 from public.party_members
    where user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'ALREADY_IN_PARTY';
  end if;

  for attempt in 1..5 loop
    new_party_code := substr(upper(replace(pg_catalog.gen_random_uuid()::text, '-', '')), 1, 16);
    begin
      insert into public.parties (web_party_code, leader_id)
      values (new_party_code, current_user_id)
      returning id into new_party_id;
      exit;
    exception when unique_violation then
      get stacked diagnostics failed_constraint = constraint_name;
      if failed_constraint <> 'parties_web_party_code_key' or attempt = 5 then
        raise;
      end if;
    end;
  end loop;

  begin
    insert into public.party_members (party_id, user_id)
    values (new_party_id, current_user_id);
  exception when unique_violation then
    get stacked diagnostics failed_constraint = constraint_name;
    if failed_constraint = 'party_members_one_active_user_idx' then
      raise exception using errcode = 'P0001', message = 'ALREADY_IN_PARTY';
    end if;
    raise;
  end;

  insert into public.party_role_requirements (party_id, role_id, required_count)
  values
    (new_party_id, 'duelist', 2),
    (new_party_id, 'controller', 1),
    (new_party_id, 'initiator', 1),
    (new_party_id, 'sentinel', 1);

  insert into public.party_activity_logs (party_id, actor_user_id, action)
  values (new_party_id, current_user_id, 'PARTY_CREATED');

  return jsonb_build_object('id', new_party_id, 'web_party_code', new_party_code);
end;
$$;

create function public.join_party(p_web_party_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  normalized_code text := upper(trim(coalesce(p_web_party_code, '')));
  target_party public.parties%rowtype;
  active_count integer;
  recent_attempts integer;
  failed_constraint text;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if normalized_code !~ '^[A-F0-9]{16}$' then
    return jsonb_build_object('error', 'INVALID_CODE');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(current_user_id::text, 0));
  delete from public.party_join_attempts
  where user_id = current_user_id and attempted_at < now() - interval '1 hour';
  insert into public.party_join_attempts (user_id) values (current_user_id);
  select count(*) into recent_attempts
  from public.party_join_attempts
  where user_id = current_user_id and attempted_at > now() - interval '10 minutes';
  if recent_attempts > 8 then
    return jsonb_build_object('error', 'RATE_LIMITED');
  end if;

  select * into target_party
  from public.parties
  where web_party_code = normalized_code
  for update;
  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  if target_party.status = 'FULL' then
    return jsonb_build_object('error', 'PARTY_FULL');
  end if;
  if target_party.status <> 'OPEN' then
    return jsonb_build_object('error', 'PARTY_CLOSED');
  end if;
  if exists (
    select 1 from public.party_members
    where user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    return jsonb_build_object('error', 'ALREADY_IN_PARTY');
  end if;

  select count(*) into active_count
  from public.party_members
  where party_id = target_party.id and membership_status = 'ACTIVE';
  if active_count >= target_party.max_members then
    update public.parties set status = 'FULL', updated_at = now()
    where id = target_party.id;
    return jsonb_build_object('error', 'PARTY_FULL');
  end if;

  begin
    insert into public.party_members (party_id, user_id)
    values (target_party.id, current_user_id);
  exception when unique_violation then
    get stacked diagnostics failed_constraint = constraint_name;
    if failed_constraint = 'party_members_one_active_user_idx' then
      return jsonb_build_object('error', 'ALREADY_IN_PARTY');
    end if;
    raise;
  end;

  active_count := active_count + 1;
  update public.parties
  set status = case when active_count >= max_members then 'FULL' else 'OPEN' end,
      updated_at = now()
  where id = target_party.id;

  insert into public.party_activity_logs (party_id, actor_user_id, action, target_user_id)
  values (target_party.id, current_user_id, 'MEMBER_JOINED', current_user_id);

  return jsonb_build_object('id', target_party.id);
end;
$$;

create function public.leave_party(p_party_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_party public.parties%rowtype;
  successor_user_id uuid;
  active_count integer;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into target_party from public.parties where id = p_party_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_FOUND';
  end if;
  if not exists (
    select 1 from public.party_members
    where party_id = p_party_id and user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'NOT_A_MEMBER';
  end if;

  if target_party.leader_id = current_user_id then
    select user_id into successor_user_id
    from public.party_members
    where party_id = p_party_id
      and user_id <> current_user_id
      and membership_status = 'ACTIVE'
    order by joined_at, id
    limit 1;
    if successor_user_id is not null then
      update public.parties set leader_id = successor_user_id, updated_at = now()
      where id = p_party_id;
      insert into public.party_activity_logs (
        party_id, actor_user_id, action, target_user_id, metadata
      ) values (
        p_party_id, current_user_id, 'LEADER_TRANSFERRED', successor_user_id,
        jsonb_build_object('automatic', true)
      );
    end if;
  end if;

  update public.party_members
  set membership_status = 'LEFT', left_at = now()
  where party_id = p_party_id and user_id = current_user_id and membership_status = 'ACTIVE';
  insert into public.party_activity_logs (party_id, actor_user_id, action, target_user_id)
  values (p_party_id, current_user_id, 'MEMBER_LEFT', current_user_id);

  select count(*) into active_count
  from public.party_members where party_id = p_party_id and membership_status = 'ACTIVE';

  if active_count = 0 then
    update public.parties set status = 'CLOSED', closed_at = now(), updated_at = now()
    where id = p_party_id;
    delete from public.party_invite_secrets where party_id = p_party_id;
    update public.parties set updated_at = now() where id = p_party_id;
    insert into public.party_activity_logs (party_id, actor_user_id, action)
    values (p_party_id, current_user_id, 'PARTY_CLOSED');
  elsif target_party.status = 'FULL' then
    update public.parties set status = 'OPEN', updated_at = now() where id = p_party_id;
  end if;
end;
$$;

create function public.kick_party_member(p_party_id uuid, p_target_user_id uuid)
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
  if target_party.leader_id <> current_user_id then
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

create function public.transfer_party_leader(p_party_id uuid, p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  perform 1 from public.parties where id = p_party_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_FOUND';
  end if;
  if not exists (
    select 1 from public.parties where id = p_party_id and leader_id = current_user_id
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

create function public.update_party_role_requirements(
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
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  perform 1 from public.parties where id = p_party_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_FOUND';
  end if;
  if not exists (
    select 1 from public.parties where id = p_party_id and leader_id = current_user_id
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

  insert into public.party_activity_logs (party_id, actor_user_id, action)
  values (p_party_id, current_user_id, 'ROLE_REQUIREMENTS_UPDATED');
end;
$$;

create function public.set_party_invite(
  p_party_id uuid,
  p_encrypted_value text,
  p_expires_at timestamptz default null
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
  if target_party.leader_id <> current_user_id then
    raise exception using errcode = 'P0001', message = 'NOT_LEADER';
  end if;
  if target_party.status not in ('OPEN', 'FULL') then
    raise exception using errcode = 'P0001', message = 'PARTY_CLOSED';
  end if;
  if p_encrypted_value is null or char_length(p_encrypted_value) > 5000
    or p_expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'INVALID_INVITE';
  end if;

  insert into public.party_invite_secrets (
    party_id, created_by, encrypted_value, expires_at, updated_at
  ) values (
    p_party_id, current_user_id, p_encrypted_value, p_expires_at, now()
  )
  on conflict (party_id) do update
  set created_by = excluded.created_by,
      encrypted_value = excluded.encrypted_value,
      expires_at = excluded.expires_at,
      updated_at = now();

  update public.parties set updated_at = now() where id = p_party_id;
  insert into public.party_activity_logs (party_id, actor_user_id, action)
  values (p_party_id, current_user_id, 'INVITE_UPDATED');
end;
$$;

create function public.get_party_invite(p_party_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  encrypted_secret text;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if not exists (
    select 1 from public.party_members
    where party_id = p_party_id and user_id = current_user_id and membership_status = 'ACTIVE'
  ) or not exists (
    select 1 from public.parties where id = p_party_id and status in ('OPEN', 'FULL')
  ) then
    raise exception using errcode = 'P0001', message = 'NOT_A_MEMBER';
  end if;

  select encrypted_value into encrypted_secret
  from public.party_invite_secrets
  where party_id = p_party_id and (expires_at is null or expires_at > now());
  return encrypted_secret;
end;
$$;

create function public.party_has_active_invite(p_party_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null or not exists (
    select 1 from public.party_members
    where party_id = p_party_id and user_id = current_user_id and membership_status = 'ACTIVE'
  ) or not exists (
    select 1 from public.parties where id = p_party_id and status in ('OPEN', 'FULL')
  ) then
    return false;
  end if;

  return exists (
    select 1 from public.party_invite_secrets
    where party_id = p_party_id and (expires_at is null or expires_at > now())
  );
end;
$$;

create function public.clear_party_invite(p_party_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  perform 1 from public.parties where id = p_party_id and leader_id = current_user_id for update;
  if not found then
    if exists (select 1 from public.parties where id = p_party_id) then
      raise exception using errcode = 'P0001', message = 'NOT_LEADER';
    end if;
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_FOUND';
  end if;

  delete from public.party_invite_secrets where party_id = p_party_id;
  insert into public.party_activity_logs (party_id, actor_user_id, action)
  values (p_party_id, current_user_id, 'INVITE_UPDATED');
end;
$$;

create function public.close_party(p_party_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  perform 1 from public.parties where id = p_party_id and leader_id = current_user_id for update;
  if not found then
    if exists (select 1 from public.parties where id = p_party_id) then
      raise exception using errcode = 'P0001', message = 'NOT_LEADER';
    end if;
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_FOUND';
  end if;

  update public.parties
  set status = 'CLOSED', closed_at = now(), updated_at = now()
  where id = p_party_id and status in ('OPEN', 'FULL');
  update public.party_members
  set membership_status = 'LEFT', left_at = now()
  where party_id = p_party_id and membership_status = 'ACTIVE';
  delete from public.party_invite_secrets where party_id = p_party_id;
  insert into public.party_activity_logs (party_id, actor_user_id, action)
  values (p_party_id, current_user_id, 'PARTY_CLOSED');
end;
$$;

revoke all on function public.create_party() from public, anon;
revoke all on function public.join_party(text) from public, anon;
revoke all on function public.leave_party(uuid) from public, anon;
revoke all on function public.kick_party_member(uuid, uuid) from public, anon;
revoke all on function public.transfer_party_leader(uuid, uuid) from public, anon;
revoke all on function public.update_party_role_requirements(uuid, smallint, smallint, smallint, smallint) from public, anon;
revoke all on function public.set_party_invite(uuid, text, timestamptz) from public, anon;
revoke all on function public.get_party_invite(uuid) from public, anon;
revoke all on function public.party_has_active_invite(uuid) from public, anon;
revoke all on function public.clear_party_invite(uuid) from public, anon;
revoke all on function public.close_party(uuid) from public, anon;

grant execute on function public.create_party() to authenticated;
grant execute on function public.join_party(text) to authenticated;
grant execute on function public.leave_party(uuid) to authenticated;
grant execute on function public.kick_party_member(uuid, uuid) to authenticated;
grant execute on function public.transfer_party_leader(uuid, uuid) to authenticated;
grant execute on function public.update_party_role_requirements(uuid, smallint, smallint, smallint, smallint) to authenticated;
grant execute on function public.set_party_invite(uuid, text, timestamptz) to authenticated;
grant execute on function public.get_party_invite(uuid) to authenticated;
grant execute on function public.party_has_active_invite(uuid) to authenticated;
grant execute on function public.clear_party_invite(uuid) to authenticated;
grant execute on function public.close_party(uuid) to authenticated;

alter table public.parties enable row level security;
alter table public.party_members enable row level security;
alter table public.party_role_requirements enable row level security;
alter table public.party_invite_secrets enable row level security;
alter table public.party_activity_logs enable row level security;
alter table public.party_join_attempts enable row level security;

create policy "Active party members can read their party"
  on public.parties for select to authenticated
  using (public.is_active_party_member(id));

create policy "Active party members can read the roster"
  on public.party_members for select to authenticated
  using (public.is_active_party_member(party_id));

create policy "Active party members can read role requirements"
  on public.party_role_requirements for select to authenticated
  using (public.is_active_party_member(party_id));

create policy "Active party members can read activity"
  on public.party_activity_logs for select to authenticated
  using (public.is_active_party_member(party_id));

create policy "Party members can read profiles of active teammates"
  on public.player_profiles for select to authenticated
  using (
    exists (
      select 1 from public.party_members teammate
      where teammate.user_id = player_profiles.user_id
        and teammate.membership_status = 'ACTIVE'
        and public.is_active_party_member(teammate.party_id)
    )
  );

create policy "Party members can read active teammates role preferences"
  on public.player_role_preferences for select to authenticated
  using (
    exists (
      select 1 from public.party_members teammate
      where teammate.user_id = player_role_preferences.user_id
        and teammate.membership_status = 'ACTIVE'
        and public.is_active_party_member(teammate.party_id)
    )
  );

create policy "Party members can read active teammates Riot account"
  on public.riot_accounts for select to authenticated
  using (
    exists (
      select 1 from public.party_members teammate
      where teammate.user_id = riot_accounts.user_id
        and teammate.membership_status = 'ACTIVE'
        and public.is_active_party_member(teammate.party_id)
    )
  );

revoke all on table public.parties, public.party_members,
  public.party_role_requirements, public.party_invite_secrets,
  public.party_activity_logs, public.party_join_attempts
  from public, anon, authenticated;

grant select on public.parties, public.party_members,
  public.party_role_requirements, public.party_activity_logs to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'parties',
      'party_members',
      'party_role_requirements',
      'party_activity_logs'
    ] loop
      if not exists (
        select 1
        from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end;
$$;
