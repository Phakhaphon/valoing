alter table public.party_invite_secrets
  add column if not exists value_type text not null default 'INVITE_URL'
  check (value_type in ('PARTY_CODE', 'INVITE_URL'));

alter table public.party_invite_secrets enable row level security;
revoke all on table public.party_invite_secrets from public, anon, authenticated;

drop function if exists public.set_party_invite(uuid, text, timestamptz);

create function public.set_party_invite(
  p_party_id uuid,
  p_encrypted_value text,
  p_expires_at timestamptz default null,
  p_value_type text default 'INVITE_URL'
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
    or p_value_type not in ('PARTY_CODE', 'INVITE_URL')
    or p_expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'INVALID_INVITE';
  end if;

  insert into public.party_invite_secrets (
    party_id, created_by, encrypted_value, value_type, expires_at, updated_at
  ) values (
    p_party_id, current_user_id, p_encrypted_value, p_value_type, p_expires_at, now()
  )
  on conflict (party_id) do update
  set created_by = excluded.created_by,
      encrypted_value = excluded.encrypted_value,
      value_type = excluded.value_type,
      expires_at = excluded.expires_at,
      updated_at = now();

  update public.parties set updated_at = now() where id = p_party_id;
  insert into public.party_activity_logs (party_id, actor_user_id, action)
  values (p_party_id, current_user_id, 'INVITE_UPDATED');
end;
$$;

revoke all on function public.set_party_invite(uuid, text, timestamptz, text) from public, anon;
grant execute on function public.set_party_invite(uuid, text, timestamptz, text) to authenticated;

create table public.matching_queue (
  id uuid primary key default gen_random_uuid(),
  queue_type text not null check (queue_type in ('SOLO', 'PARTY')),
  party_id uuid references public.parties (id) on delete restrict,
  created_by uuid not null references public.users (id) on delete restrict,
  idempotency_key uuid not null,
  status text not null default 'WAITING'
    check (status in ('WAITING', 'MATCHED', 'CANCELLED', 'EXPIRED', 'FAILED')),
  member_count smallint not null,
  created_at timestamptz not null default now(),
  matched_at timestamptz,
  expires_at timestamptz not null,
  cancelled_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (created_by, idempotency_key),
  check (
    (queue_type = 'SOLO' and party_id is null and member_count = 1)
    or (queue_type = 'PARTY' and party_id is not null and member_count between 2 and 5)
  ),
  check (
    (status = 'MATCHED' and matched_at is not null)
    or status <> 'MATCHED'
  ),
  check (
    (status = 'CANCELLED' and cancelled_at is not null)
    or status <> 'CANCELLED'
  )
);

create unique index matching_queue_party_waiting_idx
  on public.matching_queue (party_id) where queue_type = 'PARTY' and status = 'WAITING';
create index matching_queue_waiting_fifo_idx
  on public.matching_queue (created_at, id) where status = 'WAITING';

create table public.matching_queue_members (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid not null references public.matching_queue (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete restrict,
  party_id uuid references public.parties (id) on delete restrict,
  membership_status text not null default 'ACTIVE' check (membership_status in ('ACTIVE', 'INACTIVE')),
  created_at timestamptz not null default now(),
  unique (queue_id, user_id)
);

create unique index matching_queue_one_active_user_idx
  on public.matching_queue_members (user_id) where membership_status = 'ACTIVE';
create index matching_queue_members_user_idx
  on public.matching_queue_members (user_id, queue_id);
create index matching_queue_members_party_idx
  on public.matching_queue_members (party_id, queue_id) where party_id is not null;

create table public.queue_invite_secrets (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid not null references public.matching_queue (id) on delete cascade,
  owner_user_id uuid not null references public.users (id) on delete restrict,
  source_type text not null check (source_type in ('SOLO', 'PARTY')),
  encrypted_value text not null,
  value_type text not null check (value_type in ('PARTY_CODE', 'INVITE_URL')),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'CONSUMED', 'EXPIRED', 'REVOKED')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (queue_id, owner_user_id)
);

create index queue_invite_active_idx
  on public.queue_invite_secrets (queue_id, created_at)
  where status = 'ACTIVE';

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  match_code text not null unique check (match_code ~ '^[A-F0-9]{12}$'),
  status text not null default 'FOUND'
    check (status in ('FOUND', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'EXPIRED')),
  team_leader_user_id uuid not null references public.users (id) on delete restrict,
  invite_owner_user_id uuid not null references public.users (id) on delete restrict,
  member_count smallint not null default 5 check (member_count = 5),
  created_at timestamptz not null default now(),
  found_at timestamptz not null default now(),
  expires_at timestamptz not null,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  check (team_leader_user_id = invite_owner_user_id)
);

create index matches_status_expiration_idx on public.matches (status, expires_at);

create table public.match_members (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete restrict,
  source_queue_id uuid not null references public.matching_queue (id) on delete restrict,
  source_party_id uuid references public.parties (id) on delete restrict,
  membership_status text not null default 'ACTIVE' check (membership_status in ('ACTIVE', 'INACTIVE')),
  joined_at timestamptz not null default now(),
  unique (match_id, user_id)
);

create unique index match_members_one_active_user_idx
  on public.match_members (user_id) where membership_status = 'ACTIVE';
create index match_members_user_match_idx on public.match_members (user_id, match_id);

create table public.match_invite_secrets (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches (id) on delete cascade,
  owner_user_id uuid not null references public.users (id) on delete restrict,
  encrypted_value text not null,
  value_type text not null check (value_type in ('PARTY_CODE', 'INVITE_URL')),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'CONSUMED', 'EXPIRED', 'REVOKED')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.matching_events (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid references public.matching_queue (id) on delete set null,
  match_id uuid references public.matches (id) on delete set null,
  event_type text not null check (
    event_type in (
      'QUEUE_JOINED', 'QUEUE_CANCELLED', 'QUEUE_EXPIRED', 'QUEUE_MATCHED',
      'MATCH_CREATED', 'MATCH_FOUND', 'MATCH_ACTIVATED', 'MATCH_COMPLETED',
      'MATCH_CANCELLED', 'MATCH_EXPIRED', 'MATCH_LEADER_SELECTED',
      'MATCH_MEMBER_LEFT'
    )
  ),
  actor_user_id uuid references public.users (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index matching_events_queue_idx on public.matching_events (queue_id, created_at desc);
create index matching_events_match_idx on public.matching_events (match_id, created_at desc);

create table public.match_completion_votes (
  match_id uuid not null references public.matches (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete restrict,
  voted_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

create table public.match_invite_reads (
  user_id uuid not null references public.users (id) on delete cascade,
  read_at timestamptz not null default now()
);

create index match_invite_reads_user_time_idx on public.match_invite_reads (user_id, read_at desc);

create function public.is_matching_queue_member(p_queue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.matching_queue_members member
    where member.queue_id = p_queue_id and member.user_id = (select auth.uid())
  );
$$;

create function public.is_match_member(p_match_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.match_members member
    where member.match_id = p_match_id and member.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_matching_queue_member(uuid) from public, anon;
revoke all on function public.is_match_member(uuid) from public, anon;
grant execute on function public.is_matching_queue_member(uuid) to authenticated;
grant execute on function public.is_match_member(uuid) to authenticated;

alter table public.matching_queue enable row level security;
alter table public.matching_queue_members enable row level security;
alter table public.queue_invite_secrets enable row level security;
alter table public.matches enable row level security;
alter table public.match_members enable row level security;
alter table public.match_invite_secrets enable row level security;
alter table public.matching_events enable row level security;
alter table public.match_completion_votes enable row level security;
alter table public.match_invite_reads enable row level security;

revoke all on table public.matching_queue, public.matching_queue_members,
  public.queue_invite_secrets, public.matches, public.match_members,
  public.match_invite_secrets, public.matching_events,
  public.match_completion_votes, public.match_invite_reads
  from public, anon, authenticated;

create policy "Queue members can read their own queue unit"
  on public.matching_queue for select to authenticated
  using (public.is_matching_queue_member(id));

create policy "Queue members can read their own unit roster"
  on public.matching_queue_members for select to authenticated
  using (public.is_matching_queue_member(queue_id));

create policy "Match members can read their own match"
  on public.matches for select to authenticated
  using (public.is_match_member(id));

create policy "Match members can read their own roster"
  on public.match_members for select to authenticated
  using (public.is_match_member(match_id));

create policy "Match participants can read matching history"
  on public.matching_events for select to authenticated
  using (
    (queue_id is not null and exists (
      select 1 from public.matching_queue queue
      where queue.id = matching_events.queue_id
        and public.is_matching_queue_member(queue.id)
    ))
    or
    (match_id is not null and exists (
      select 1 from public.matches match
      where match.id = matching_events.match_id
        and public.is_match_member(match.id)
    ))
  );

create policy "Match members can read teammate profiles"
  on public.player_profiles for select to authenticated
  using (
    exists (
      select 1 from public.match_members teammate
      where teammate.user_id = player_profiles.user_id
        and public.is_match_member(teammate.match_id)
    )
  );

create policy "Match members can read teammate Riot accounts"
  on public.riot_accounts for select to authenticated
  using (
    exists (
      select 1 from public.match_members teammate
      where teammate.user_id = riot_accounts.user_id
        and public.is_match_member(teammate.match_id)
    )
  );

create or replace function public.party_queue_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.leader_id is distinct from old.leader_id
    and exists (
      select 1 from public.matching_queue
      where party_id = old.id and queue_type = 'PARTY' and status = 'WAITING'
    ) then
    raise exception using errcode = 'P0001', message = 'PARTY_IN_QUEUE';
  end if;
  return new;
end;
$$;

create trigger party_queue_leader_guard
  before update of leader_id on public.parties
  for each row execute function public.party_queue_guard();

create or replace function public.party_member_queue_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.membership_status = 'ACTIVE'
    and new.membership_status <> 'ACTIVE'
    and exists (
      select 1 from public.matching_queue
      where party_id = old.party_id and queue_type = 'PARTY' and status = 'WAITING'
    ) then
    raise exception using errcode = 'P0001', message = 'PARTY_IN_QUEUE';
  end if;
  return new;
end;
$$;

create trigger party_member_queue_guard
  before update of membership_status on public.party_members
  for each row execute function public.party_member_queue_guard();

create function public.party_invite_queue_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_party_id uuid;
begin
  if tg_op = 'DELETE' then
    target_party_id := old.party_id;
  else
    target_party_id := new.party_id;
  end if;
  if exists (
    select 1 from public.matching_queue
    where party_id = target_party_id and queue_type = 'PARTY' and status = 'WAITING'
  ) then
    raise exception using errcode = 'P0001', message = 'PARTY_IN_QUEUE';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger party_invite_queue_guard
  before insert or update or delete on public.party_invite_secrets
  for each row execute function public.party_invite_queue_guard();

create function public.expire_matching_records()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  expired_count integer := 0;
  changed record;
begin
  for changed in
    update public.matching_queue
    set status = 'EXPIRED', updated_at = now()
    where status = 'WAITING' and expires_at <= now()
    returning id, created_by
  loop
    update public.matching_queue_members
      set membership_status = 'INACTIVE' where queue_id = changed.id;
    update public.queue_invite_secrets
      set status = 'EXPIRED', updated_at = now()
      where queue_id = changed.id and status = 'ACTIVE';
    insert into public.matching_events (queue_id, event_type, actor_user_id)
      values (changed.id, 'QUEUE_EXPIRED', changed.created_by);
    expired_count := expired_count + 1;
  end loop;

  for changed in
    update public.matches
    set status = 'EXPIRED', updated_at = now()
    where status in ('FOUND', 'ACTIVE') and expires_at <= now()
    returning id
  loop
    update public.match_members set membership_status = 'INACTIVE' where match_id = changed.id;
    update public.match_invite_secrets
      set status = 'EXPIRED', updated_at = now()
      where match_id = changed.id and status = 'ACTIVE';
    insert into public.matching_events (match_id, event_type)
      values (changed.id, 'MATCH_EXPIRED');
  end loop;

  return expired_count;
end;
$$;

create function public.match_waiting_queues()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_queue_ids uuid[];
  selected_invite public.queue_invite_secrets%rowtype;
  new_match_id uuid;
  new_match_code text;
  matches_created jsonb := '[]'::jsonb;
  match_iteration integer := 0;
  selected_member_count integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(827341925);
  perform public.expire_matching_records();

  loop
    exit when match_iteration >= 10;

    with recursive waiting_units as (
      select
        queue.id,
        queue.member_count::integer as member_count,
        queue.created_at,
        row_number() over (order by queue.created_at, queue.id)::integer as unit_order
      from public.matching_queue queue
      where queue.status = 'WAITING'
        and queue.expires_at > now()
        and exists (
          select 1
          from public.matching_queue_members member
          where member.queue_id = queue.id
            and member.membership_status = 'ACTIVE'
          group by member.queue_id
          having count(*) = queue.member_count
        )
        and exists (
          select 1 from public.queue_invite_secrets invite
          where invite.queue_id = queue.id
            and invite.status = 'ACTIVE'
            and (invite.expires_at is null or invite.expires_at > now())
        )
    ),
    combinations(queue_ids, total_members, last_order, unit_count, oldest_created) as (
      select
        array[unit.id]::uuid[],
        unit.member_count,
        unit.unit_order,
        1,
        unit.created_at
      from waiting_units unit
      where unit.member_count <= 5

      union all

      select
        combination.queue_ids || unit.id,
        combination.total_members + unit.member_count,
        unit.unit_order,
        combination.unit_count + 1,
        combination.oldest_created
      from combinations combination
      join waiting_units unit on unit.unit_order > combination.last_order
      where combination.total_members + unit.member_count <= 5
        and combination.unit_count < 5
    ),
    exact_teams as (
      select combination.queue_ids, combination.oldest_created, combination.unit_count
      from combinations combination
      where combination.total_members = 5
        and (
          select count(distinct member.user_id)
          from public.matching_queue_members member
          where member.queue_id = any(combination.queue_ids)
            and member.membership_status = 'ACTIVE'
        ) = 5
        and (
          select count(*)
          from public.matching_queue_members member
          where member.queue_id = any(combination.queue_ids)
            and member.membership_status = 'ACTIVE'
        ) = 5
        and not exists (
          select 1
          from public.matching_queue_members member
          join public.match_members active_match
            on active_match.user_id = member.user_id
            and active_match.membership_status = 'ACTIVE'
          where member.queue_id = any(combination.queue_ids)
            and member.membership_status = 'ACTIVE'
        )
    )
    select team.queue_ids
    into selected_queue_ids
    from exact_teams team
    order by team.oldest_created, team.unit_count desc, team.queue_ids
    limit 1;

    exit when selected_queue_ids is null;

    perform queue.id
    from public.matching_queue queue
    where queue.id = any(selected_queue_ids)
    order by queue.created_at, queue.id
    for update;

    if exists (
      select 1 from public.matching_queue
      where id = any(selected_queue_ids) and (status <> 'WAITING' or expires_at <= now())
    ) then
      selected_queue_ids := null;
      continue;
    end if;

    select count(*) into selected_member_count
    from public.matching_queue_members member
    where member.queue_id = any(selected_queue_ids)
      and member.membership_status = 'ACTIVE';
    if selected_member_count <> 5 then
      selected_queue_ids := null;
      continue;
    end if;

    select invite.*
    into selected_invite
    from public.queue_invite_secrets invite
    join public.matching_queue queue on queue.id = invite.queue_id
    join public.matching_queue_members member
      on member.queue_id = invite.queue_id
      and member.user_id = invite.owner_user_id
      and member.membership_status = 'ACTIVE'
    where invite.queue_id = any(selected_queue_ids)
      and invite.status = 'ACTIVE'
      and (invite.expires_at is null or invite.expires_at > now())
    order by (invite.source_type = 'PARTY') desc, queue.created_at, invite.owner_user_id
    limit 1;

    if selected_invite.owner_user_id is null then
      selected_queue_ids := null;
      continue;
    end if;

    new_match_code := substr(upper(replace(pg_catalog.gen_random_uuid()::text, '-', '')), 1, 12);
    insert into public.matches (
      match_code, team_leader_user_id, invite_owner_user_id, expires_at
    ) values (
      new_match_code,
      selected_invite.owner_user_id,
      selected_invite.owner_user_id,
      now() + interval '2 hours'
    )
    returning id into new_match_id;

    insert into public.match_members (match_id, user_id, source_queue_id, source_party_id)
    select new_match_id, member.user_id, member.queue_id, member.party_id
    from public.matching_queue_members member
    where member.queue_id = any(selected_queue_ids)
      and member.membership_status = 'ACTIVE';

    if (select count(*) from public.match_members where match_id = new_match_id) <> 5 then
      raise exception using errcode = 'P0001', message = 'MATCH_MEMBER_COUNT_INVALID';
    end if;

    insert into public.match_invite_secrets (
      match_id, owner_user_id, encrypted_value, value_type, expires_at
    ) values (
      new_match_id, selected_invite.owner_user_id, selected_invite.encrypted_value,
      selected_invite.value_type, now() + interval '2 hours'
    );

    update public.matching_queue
    set status = 'MATCHED', matched_at = now(), updated_at = now()
    where id = any(selected_queue_ids);
    update public.matching_queue_members
    set membership_status = 'INACTIVE'
    where queue_id = any(selected_queue_ids) and membership_status = 'ACTIVE';
    update public.queue_invite_secrets
    set status = 'CONSUMED', updated_at = now()
    where queue_id = any(selected_queue_ids) and status = 'ACTIVE';

    insert into public.matching_events (queue_id, match_id, event_type)
    select queue_id, new_match_id, 'QUEUE_MATCHED'
    from unnest(selected_queue_ids) as queue_id;
    insert into public.matching_events (match_id, event_type)
    values
      (new_match_id, 'MATCH_CREATED'),
      (new_match_id, 'MATCH_FOUND'),
      (new_match_id, 'MATCH_LEADER_SELECTED');

    matches_created := matches_created || jsonb_build_array(
      jsonb_build_object('matchId', new_match_id, 'matchCode', new_match_code)
    );
    match_iteration := match_iteration + 1;
    selected_queue_ids := null;
    selected_invite := null;
  end loop;

  return jsonb_build_object('matches', matches_created);
end;
$$;

create function public.join_solo_queue(
  p_idempotency_key uuid,
  p_encrypted_invite text,
  p_value_type text,
  p_timeout_minutes integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  new_queue_id uuid;
  existing_queue public.matching_queue%rowtype;
  user_match_id uuid;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_idempotency_key is null
    or p_encrypted_invite is null
    or char_length(p_encrypted_invite) > 5000
    or p_value_type not in ('PARTY_CODE', 'INVITE_URL')
    or p_timeout_minutes not between 5 and 120 then
    raise exception using errcode = 'P0001', message = 'INVALID_QUEUE_REQUEST';
  end if;
  if not exists (
    select 1 from public.riot_accounts account
    where account.user_id = current_user_id
      and account.puuid is not null
      and account.game_name is not null
      and account.tag_line is not null
      and account.connected_at is not null
  ) then
    raise exception using errcode = 'P0001', message = 'RIOT_ACCOUNT_REQUIRED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(current_user_id::text, 0));
  perform public.expire_matching_records();

  select * into existing_queue from public.matching_queue
  where created_by = current_user_id and idempotency_key = p_idempotency_key;
  if found then
    perform public.match_waiting_queues();
    return jsonb_build_object('queueId', existing_queue.id, 'status', existing_queue.status);
  end if;

  if exists (
    select 1 from public.party_members
    where user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'IN_PARTY';
  end if;
  if exists (
    select 1 from public.matching_queue_members member
    join public.matching_queue queue on queue.id = member.queue_id
    where member.user_id = current_user_id
      and member.membership_status = 'ACTIVE'
      and queue.status = 'WAITING'
  ) then
    raise exception using errcode = 'P0001', message = 'ALREADY_QUEUED';
  end if;
  if exists (
    select 1 from public.match_members member
    join public.matches match on match.id = member.match_id
    where member.user_id = current_user_id
      and member.membership_status = 'ACTIVE'
      and match.status in ('FOUND', 'ACTIVE')
      and match.expires_at > now()
  ) then
    raise exception using errcode = 'P0001', message = 'ACTIVE_MATCH';
  end if;

  insert into public.matching_queue (
    queue_type, created_by, idempotency_key, member_count, expires_at
  ) values (
    'SOLO', current_user_id, p_idempotency_key, 1, now() + make_interval(mins => p_timeout_minutes)
  )
  returning id into new_queue_id;
  insert into public.matching_queue_members (queue_id, user_id)
    values (new_queue_id, current_user_id);
  insert into public.queue_invite_secrets (
    queue_id, owner_user_id, source_type, encrypted_value, value_type, expires_at
  ) values (
    new_queue_id, current_user_id, 'SOLO', p_encrypted_invite,
    p_value_type, now() + make_interval(mins => p_timeout_minutes)
  );
  insert into public.matching_events (queue_id, event_type, actor_user_id)
    values (new_queue_id, 'QUEUE_JOINED', current_user_id);

  perform public.match_waiting_queues();

  select * into existing_queue from public.matching_queue where id = new_queue_id;
  select member.match_id into user_match_id
  from public.match_members member
  where member.source_queue_id = new_queue_id
  limit 1;

  return jsonb_build_object(
    'queueId', new_queue_id,
    'status', existing_queue.status,
    'matchId', user_match_id
  );
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'ALREADY_QUEUED';
end;
$$;

create function public.join_party_queue(
  p_party_id uuid,
  p_idempotency_key uuid,
  p_timeout_minutes integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_party public.parties%rowtype;
  new_queue_id uuid;
  existing_queue public.matching_queue%rowtype;
  active_count integer;
  user_match_id uuid;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_party_id is null or p_idempotency_key is null or p_timeout_minutes not between 5 and 120 then
    raise exception using errcode = 'P0001', message = 'INVALID_QUEUE_REQUEST';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(current_user_id::text, 0));
  perform public.expire_matching_records();

  select * into existing_queue from public.matching_queue
  where created_by = current_user_id and idempotency_key = p_idempotency_key;
  if found then
    perform public.match_waiting_queues();
    return jsonb_build_object('queueId', existing_queue.id, 'status', existing_queue.status);
  end if;

  select * into target_party from public.parties where id = p_party_id for update;
  if not found or target_party.status not in ('OPEN', 'FULL') then
    raise exception using errcode = 'P0001', message = 'PARTY_NOT_QUEUEABLE';
  end if;
  if target_party.leader_id <> current_user_id or not exists (
    select 1 from public.party_members
    where party_id = p_party_id and user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'NOT_LEADER';
  end if;

  select count(*) into active_count from public.party_members
  where party_id = p_party_id and membership_status = 'ACTIVE';
  if active_count < 2 or active_count > 5 then
    raise exception using errcode = 'P0001', message = 'PARTY_SIZE_INVALID';
  end if;
  if (
    select count(*)
    from public.party_members party_member
    join public.riot_accounts account on account.user_id = party_member.user_id
    where party_member.party_id = p_party_id
      and party_member.membership_status = 'ACTIVE'
      and account.puuid is not null
      and account.game_name is not null
      and account.tag_line is not null
      and account.connected_at is not null
  ) <> active_count then
    raise exception using errcode = 'P0001', message = 'RIOT_ACCOUNT_REQUIRED';
  end if;
  if not exists (
    select 1 from public.party_invite_secrets invite
    where invite.party_id = p_party_id and (invite.expires_at is null or invite.expires_at > now())
  ) then
    raise exception using errcode = 'P0001', message = 'PARTY_INVITE_REQUIRED';
  end if;
  if exists (
    select 1
    from public.party_members party_member
    where party_member.party_id = p_party_id
      and party_member.membership_status = 'ACTIVE'
      and (
        exists (
          select 1 from public.matching_queue_members queue_member
          join public.matching_queue queue on queue.id = queue_member.queue_id
          where queue_member.user_id = party_member.user_id
            and queue_member.membership_status = 'ACTIVE'
            and queue.status = 'WAITING'
        )
        or exists (
          select 1 from public.match_members match_member
          join public.matches match on match.id = match_member.match_id
          where match_member.user_id = party_member.user_id
            and match_member.membership_status = 'ACTIVE'
            and match.status in ('FOUND', 'ACTIVE')
            and match.expires_at > now()
        )
      )
  ) then
    raise exception using errcode = 'P0001', message = 'PARTY_MEMBER_BUSY';
  end if;

  insert into public.matching_queue (
    queue_type, party_id, created_by, idempotency_key, member_count, expires_at
  ) values (
    'PARTY', p_party_id, current_user_id, p_idempotency_key,
    active_count, now() + make_interval(mins => p_timeout_minutes)
  )
  returning id into new_queue_id;

  insert into public.matching_queue_members (queue_id, user_id, party_id)
  select new_queue_id, user_id, p_party_id
  from public.party_members
  where party_id = p_party_id and membership_status = 'ACTIVE';

  insert into public.queue_invite_secrets (
    queue_id, owner_user_id, source_type, encrypted_value, value_type, expires_at
  )
  select
    new_queue_id, party_invite.created_by, 'PARTY',
    party_invite.encrypted_value, party_invite.value_type,
    least(
      now() + make_interval(mins => p_timeout_minutes),
      coalesce(party_invite.expires_at, now() + make_interval(mins => p_timeout_minutes))
    )
  from public.party_invite_secrets party_invite
  where party_invite.party_id = p_party_id
    and party_invite.created_by = current_user_id
    and (party_invite.expires_at is null or party_invite.expires_at > now());
  if not found then
    raise exception using errcode = 'P0001', message = 'PARTY_INVITE_OWNER_INVALID';
  end if;

  insert into public.matching_events (queue_id, event_type, actor_user_id)
    values (new_queue_id, 'QUEUE_JOINED', current_user_id);

  perform public.match_waiting_queues();

  select * into existing_queue from public.matching_queue where id = new_queue_id;
  select member.match_id into user_match_id
  from public.match_members member where member.source_queue_id = new_queue_id limit 1;

  return jsonb_build_object(
    'queueId', new_queue_id,
    'status', existing_queue.status,
    'queueType', existing_queue.queue_type,
    'memberCount', existing_queue.member_count,
    'matchId', user_match_id
  );
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'QUEUE_CONFLICT';
end;
$$;

create function public.get_my_matching_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_queue public.matching_queue%rowtype;
  current_match public.matches%rowtype;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  perform public.expire_matching_records();

  select queue.* into current_queue
  from public.matching_queue queue
  join public.matching_queue_members member on member.queue_id = queue.id
  where member.user_id = current_user_id
    and (queue.status = 'WAITING' or queue.status = 'MATCHED')
  order by queue.created_at desc
  limit 1;

  if current_queue.id is null then
    return jsonb_build_object('status', 'IDLE');
  end if;

  if current_queue.status = 'MATCHED' then
    select match.* into current_match
    from public.match_members member
    join public.matches match on match.id = member.match_id
    where member.source_queue_id = current_queue.id
      and member.user_id = current_user_id
      and match.status in ('FOUND', 'ACTIVE');
  end if;

  return jsonb_build_object(
    'queueId', current_queue.id,
    'queueType', current_queue.queue_type,
    'partyId', current_queue.party_id,
    'status', current_queue.status,
    'memberCount', current_queue.member_count,
    'createdAt', current_queue.created_at,
    'expiresAt', current_queue.expires_at,
    'matchId', current_match.id,
    'matchCode', current_match.match_code,
    'matchStatus', current_match.status,
    'matchExpiresAt', current_match.expires_at
  );
end;
$$;

create function public.cancel_my_queue()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_queue public.matching_queue%rowtype;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  perform public.expire_matching_records();

  select queue.* into target_queue
  from public.matching_queue queue
  join public.matching_queue_members member on member.queue_id = queue.id
  where member.user_id = current_user_id and queue.status = 'WAITING'
  order by queue.created_at desc
  limit 1
  for update of queue;
  if not found then
    return jsonb_build_object('status', 'NOT_WAITING');
  end if;

  if target_queue.queue_type = 'SOLO' and target_queue.created_by <> current_user_id then
    raise exception using errcode = 'P0001', message = 'NOT_QUEUE_OWNER';
  end if;
  if target_queue.queue_type = 'PARTY' and not exists (
    select 1 from public.parties
    where id = target_queue.party_id and leader_id = current_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'NOT_LEADER';
  end if;

  update public.matching_queue
  set status = 'CANCELLED', cancelled_at = now(), updated_at = now()
  where id = target_queue.id and status = 'WAITING';
  if not found then
    return jsonb_build_object('status', 'NOT_WAITING');
  end if;
  update public.matching_queue_members
  set membership_status = 'INACTIVE'
  where queue_id = target_queue.id and membership_status = 'ACTIVE';
  update public.queue_invite_secrets
  set status = 'REVOKED', updated_at = now()
  where queue_id = target_queue.id and status = 'ACTIVE';
  insert into public.matching_events (queue_id, event_type, actor_user_id)
  values (target_queue.id, 'QUEUE_CANCELLED', current_user_id);

  return jsonb_build_object('status', 'CANCELLED');
end;
$$;

create function public.get_match_invite(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  encrypted_secret text;
  secret_value_type text;
  recent_reads integer;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  perform public.expire_matching_records();
  if not exists (
    select 1 from public.match_members
    where match_id = p_match_id and user_id = current_user_id
      and membership_status = 'ACTIVE'
  ) or not exists (
    select 1 from public.matches
    where id = p_match_id and status in ('FOUND', 'ACTIVE') and expires_at > now()
  ) then
    raise exception using errcode = 'P0001', message = 'MATCH_ACCESS_DENIED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(current_user_id::text, 1)
  );
  delete from public.match_invite_reads
  where user_id = current_user_id and read_at < now() - interval '1 hour';
  select count(*) into recent_reads
  from public.match_invite_reads
  where user_id = current_user_id and read_at > now() - interval '1 minute';
  if recent_reads >= 10 then
    raise exception using errcode = 'P0001', message = 'INVITE_RATE_LIMITED';
  end if;

  select encrypted_value, value_type into encrypted_secret, secret_value_type
  from public.match_invite_secrets
  where match_id = p_match_id and owner_user_id = (
    select invite_owner_user_id from public.matches where id = p_match_id
  ) and status = 'ACTIVE' and expires_at > now();
  if encrypted_secret is null then
    raise exception using errcode = 'P0001', message = 'MATCH_INVITE_UNAVAILABLE';
  end if;

  insert into public.match_invite_reads (user_id) values (current_user_id);
  return jsonb_build_object(
    'encryptedValue', encrypted_secret,
    'valueType', secret_value_type
  );
end;
$$;

create function public.leave_my_match(p_match_id uuid)
returns jsonb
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
  perform 1 from public.matches
  where id = p_match_id and status in ('FOUND', 'ACTIVE') and expires_at > now()
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'MATCH_NOT_ACTIVE';
  end if;
  update public.match_members
  set membership_status = 'INACTIVE'
  where match_id = p_match_id
    and user_id = current_user_id
    and membership_status = 'ACTIVE';
  if not found then
    raise exception using errcode = 'P0001', message = 'MATCH_ACCESS_DENIED';
  end if;
  insert into public.matching_events (match_id, event_type, actor_user_id)
  values (p_match_id, 'MATCH_MEMBER_LEFT', current_user_id);
  return jsonb_build_object('status', 'LEFT');
end;
$$;

create function public.vote_match_completed(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_match public.matches%rowtype;
  vote_count integer;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  select * into target_match from public.matches where id = p_match_id for update;
  if not found or target_match.status not in ('FOUND', 'ACTIVE') or target_match.expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'MATCH_NOT_ACTIVE';
  end if;
  if not exists (
    select 1 from public.match_members
    where match_id = p_match_id and user_id = current_user_id and membership_status = 'ACTIVE'
  ) then
    raise exception using errcode = 'P0001', message = 'MATCH_ACCESS_DENIED';
  end if;

  insert into public.match_completion_votes (match_id, user_id)
  values (p_match_id, current_user_id)
  on conflict (match_id, user_id) do nothing;
  select count(*) into vote_count
  from public.match_completion_votes where match_id = p_match_id;

  if vote_count = target_match.member_count then
    update public.matches
    set status = 'COMPLETED', completed_at = now(), updated_at = now()
    where id = p_match_id;
    update public.match_members set membership_status = 'INACTIVE' where match_id = p_match_id;
    update public.match_invite_secrets
    set status = 'CONSUMED', updated_at = now()
    where match_id = p_match_id and status = 'ACTIVE';
    insert into public.matching_events (match_id, event_type, actor_user_id)
    values (p_match_id, 'MATCH_COMPLETED', current_user_id);
  end if;

  return jsonb_build_object('votes', vote_count, 'required', target_match.member_count);
end;
$$;

revoke all on function public.party_queue_guard() from public, anon, authenticated;
revoke all on function public.party_member_queue_guard() from public, anon, authenticated;
revoke all on function public.party_invite_queue_guard() from public, anon, authenticated;
revoke all on function public.expire_matching_records() from public, anon, authenticated;
revoke all on function public.match_waiting_queues() from public, anon, authenticated;
revoke all on function public.join_solo_queue(uuid, text, text, integer) from public, anon;
revoke all on function public.join_party_queue(uuid, uuid, integer) from public, anon;
revoke all on function public.get_my_matching_state() from public, anon;
revoke all on function public.cancel_my_queue() from public, anon;
revoke all on function public.get_match_invite(uuid) from public, anon;
revoke all on function public.vote_match_completed(uuid) from public, anon;
revoke all on function public.leave_my_match(uuid) from public, anon;

grant execute on function public.join_solo_queue(uuid, text, text, integer) to authenticated;
grant execute on function public.join_party_queue(uuid, uuid, integer) to authenticated;
grant execute on function public.get_my_matching_state() to authenticated;
grant execute on function public.cancel_my_queue() to authenticated;
grant execute on function public.get_match_invite(uuid) to authenticated;
grant execute on function public.vote_match_completed(uuid) to authenticated;
grant execute on function public.leave_my_match(uuid) to authenticated;
grant execute on function public.match_waiting_queues() to service_role;

grant select on public.matching_queue, public.matching_queue_members,
  public.matches, public.match_members, public.matching_events to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['matching_queue', 'matches'] loop
      if not exists (
        select 1 from pg_catalog.pg_publication_tables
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
