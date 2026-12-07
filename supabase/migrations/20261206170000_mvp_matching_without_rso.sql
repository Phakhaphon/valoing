alter table public.player_rank_snapshots
  alter column rr drop not null;

create or replace function public.save_player_profile(
  p_display_name text,
  p_region text,
  p_main_role text,
  p_secondary_role text,
  p_rank_tier text default null,
  p_rank_rr smallint default null,
  p_tertiary_role text default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_main_role is null
    or p_main_role not in ('duelist', 'controller', 'initiator', 'sentinel')
    or (p_secondary_role is not null and (
      p_secondary_role not in ('duelist', 'controller', 'initiator', 'sentinel')
      or p_main_role = p_secondary_role
    ))
    or (p_tertiary_role is not null and (
      p_tertiary_role not in ('duelist', 'controller', 'initiator', 'sentinel')
      or p_tertiary_role = p_main_role
      or p_tertiary_role = p_secondary_role
    )) then
    raise exception using errcode = 'P0001', message = 'INVALID_ROLE_PREFERENCES';
  end if;
  if (p_rank_tier is null and p_rank_rr is not null)
    or (p_rank_rr is not null and p_rank_rr not between 0 and 100) then
    raise exception using errcode = 'P0001', message = 'INVALID_RANK_SNAPSHOT';
  end if;

  insert into public.player_profiles (user_id, display_name, region, updated_at)
  values (current_user_id, p_display_name, p_region, now())
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        region = excluded.region,
        updated_at = now();

  delete from public.player_role_preferences where user_id = current_user_id;
  insert into public.player_role_preferences (user_id, role_id, preference_order)
  values (current_user_id, p_main_role, 1);
  if p_secondary_role is not null then
    insert into public.player_role_preferences (user_id, role_id, preference_order)
    values (current_user_id, p_secondary_role, 2);
  end if;
  if p_tertiary_role is not null then
    insert into public.player_role_preferences (user_id, role_id, preference_order)
    values (current_user_id, p_tertiary_role, case when p_secondary_role is null then 2 else 3 end);
  end if;

  if p_rank_tier is not null then
    insert into public.player_rank_snapshots (user_id, rank_tier, rr)
    values (current_user_id, trim(p_rank_tier), p_rank_rr);
  end if;
end;
$$;

create or replace function public.save_player_matching_profile(
  p_display_name text,
  p_region text,
  p_main_role text,
  p_secondary_role text,
  p_rank_tier text,
  p_tertiary_role text,
  p_kda numeric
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
  if p_rank_tier is null or public.rank_tier_index(p_rank_tier) is null then
    raise exception using errcode = 'P0001', message = 'INVALID_RANK_SNAPSHOT';
  end if;
  if p_kda is null or p_kda < 0 or p_kda > 20 then
    raise exception using errcode = 'P0001', message = 'INVALID_KDA';
  end if;

  perform public.save_player_profile(
    p_display_name, p_region, p_main_role, p_secondary_role,
    p_rank_tier, null, p_tertiary_role
  );

  insert into public.player_skill_snapshots (
    user_id, kad_ratio, match_count, period_start, period_end,
    data_source, verified_at
  ) values (
    current_user_id, round(p_kda, 3), 1, now(), now(), 'USER_PROVIDED', null
  );
end;
$$;

revoke all on function public.save_player_matching_profile(text, text, text, text, text, text, numeric)
  from public, anon;
grant execute on function public.save_player_matching_profile(text, text, text, text, text, text, numeric)
  to authenticated;

create or replace function public.has_complete_matching_profile(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists (
      select 1
      from public.player_profiles profile
      where profile.user_id = p_user_id
    )
    and exists (
      select 1
      from public.player_rank_snapshots rank
      where rank.user_id = p_user_id
        and rank.rank_tier_index is not null
        and rank.recorded_at >= now() - interval '30 days'
        and rank.recorded_at <= now()
    )
    and exists (
      select 1
      from public.player_skill_snapshots skill
      where skill.user_id = p_user_id
        and skill.kad_ratio is not null
        and skill.period_end >= now() - interval '90 days'
        and skill.period_end <= now()
    )
    and exists (
      select 1
      from public.player_role_preferences role
      where role.user_id = p_user_id
    );
$$;

revoke all on function public.has_complete_matching_profile(uuid) from public, anon, authenticated;

create or replace function public.join_solo_queue(
  p_idempotency_key uuid,
  p_encrypted_invite text default null,
  p_value_type text default null,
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
  if p_idempotency_key is null or p_timeout_minutes not between 5 and 120 then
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

  if not public.has_complete_matching_profile(current_user_id) then
    raise exception using errcode = 'P0001', message = 'MATCHING_PROFILE_REQUIRED';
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
    'queueType', existing_queue.queue_type,
    'memberCount', existing_queue.member_count,
    'matchId', user_match_id
  );
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'ALREADY_QUEUED';
end;
$$;

create or replace function public.join_party_queue(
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
  if p_party_id is null or p_idempotency_key is null
    or p_timeout_minutes not between 5 and 120 then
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
  if exists (
    select 1
    from public.party_members party_member
    where party_member.party_id = p_party_id
      and party_member.membership_status = 'ACTIVE'
      and not public.has_complete_matching_profile(party_member.user_id)
  ) then
    raise exception using errcode = 'P0001', message = 'PARTY_MEMBER_PROFILE_REQUIRED';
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

create or replace function public.score_matching_candidate(p_queue_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_ids uuid[];
  base_quality jsonb;
  active_config public.matching_configurations%rowtype;
  rank_score numeric;
  rank_confidence numeric := 0;
  rank_member_count integer := 0;
  skill_score numeric;
  skill_confidence numeric := 0;
  skill_member_count integer := 0;
  role_score numeric;
  rank_weight numeric;
  skill_weight numeric;
  role_weight numeric;
  available_weight numeric := 0;
  weighted_score numeric := 0;
  weighted_confidence numeric := 0;
  total_score numeric;
  score_confidence numeric := 0;
  missing_components jsonb := '[]'::jsonb;
begin
  select array_agg(distinct member.user_id order by member.user_id)
  into user_ids
  from public.matching_queue_members member
  where member.queue_id = any(p_queue_ids)
    and member.membership_status = 'ACTIVE';
  base_quality := public.score_matching_candidate_base(p_queue_ids);
  if coalesce(cardinality(user_ids), 0) <> 5 then
    return base_quality;
  end if;
  if exists (
    select 1
    from unnest(user_ids) left_user(user_id)
    join unnest(user_ids) right_user(user_id) on left_user.user_id < right_user.user_id
    join public.player_blocks block_entry
      on (block_entry.blocker_user_id = left_user.user_id and block_entry.blocked_user_id = right_user.user_id)
      or (block_entry.blocker_user_id = right_user.user_id and block_entry.blocked_user_id = left_user.user_id)
  ) then
    return base_quality || jsonb_build_object('eligible', false, 'safetyRejection', 'BLOCK_CONFLICT');
  end if;
  if exists (
    select 1 from public.user_sanctions sanction
    where sanction.user_id = any(user_ids)
      and sanction.sanction_type <> 'WARNING'
      and sanction.revoked_at is null
      and sanction.starts_at <= now()
      and (sanction.expires_at is null or sanction.expires_at > now())
  ) then
    return base_quality || jsonb_build_object('eligible', false, 'safetyRejection', 'ACTIVE_SANCTION');
  end if;

  select * into active_config
  from public.matching_configurations config
  where config.config_key = 'smart_matching' and config.is_active
  order by config.version desc
  limit 1;
  if active_config.id is null then
    return base_quality;
  end if;
  rank_weight := (active_config.config_json #>> '{weights,rank}')::numeric;
  skill_weight := (active_config.config_json #>> '{weights,skill}')::numeric;
  role_weight := (active_config.config_json #>> '{weights,role}')::numeric;
  role_score := nullif(base_quality ->> 'roleScore', '')::numeric;

  with ranks as (
    select distinct on (snapshot.user_id)
      snapshot.user_id,
      snapshot.rank_tier_index,
      snapshot.rr,
      snapshot.recorded_at,
      snapshot.verification_status
    from public.player_rank_snapshots snapshot
    where snapshot.user_id = any(user_ids)
      and snapshot.rank_tier_index is not null
      and snapshot.recorded_at <= now()
      and snapshot.recorded_at >= now() - make_interval(
        days => (active_config.config_json ->> 'rankFreshnessDays')::integer
      )
    order by snapshot.user_id, snapshot.recorded_at desc
  )
  select count(*) into rank_member_count from ranks;

  with ranks as (
    select distinct on (snapshot.user_id)
      snapshot.user_id, snapshot.rank_tier_index, snapshot.rr
    from public.player_rank_snapshots snapshot
    where snapshot.user_id = any(user_ids)
      and snapshot.rank_tier_index is not null
      and snapshot.recorded_at <= now()
      and snapshot.recorded_at >= now() - make_interval(
        days => (active_config.config_json ->> 'rankFreshnessDays')::integer
      )
    order by snapshot.user_id, snapshot.recorded_at desc
  ),
  pairs as (
    select
      abs(left_rank.rank_tier_index - right_rank.rank_tier_index)::numeric
      + case
        when left_rank.rank_tier_index = right_rank.rank_tier_index
          and left_rank.rr is not null and right_rank.rr is not null
          then abs(left_rank.rr - right_rank.rr) / 100.0
        else 0
      end as distance
    from ranks left_rank
    join ranks right_rank on left_rank.user_id < right_rank.user_id
  )
  select case when count(*) = 0 then null
    else greatest(0, 100 - 100 * avg(distance) / 25) end
  into rank_score
  from pairs;

  with ranks as (
    select distinct on (snapshot.user_id)
      snapshot.user_id, snapshot.recorded_at, snapshot.verification_status
    from public.player_rank_snapshots snapshot
    where snapshot.user_id = any(user_ids)
      and snapshot.rank_tier_index is not null
      and snapshot.recorded_at <= now()
      and snapshot.recorded_at >= now() - make_interval(
        days => (active_config.config_json ->> 'rankFreshnessDays')::integer
      )
    order by snapshot.user_id, snapshot.recorded_at desc
  )
  select coalesce(avg(
    greatest(0, 1 - extract(epoch from (now() - ranks.recorded_at))
      / ((active_config.config_json ->> 'rankFreshnessDays')::integer * 86400))
    * case ranks.verification_status when 'RIOT_VERIFIED' then 1 else 0.6 end
  ), 0) * count(*) / 5.0
  into rank_confidence
  from ranks;

  with skills as (
    select distinct on (snapshot.user_id)
      snapshot.user_id, snapshot.kad_ratio, snapshot.period_end
    from public.player_skill_snapshots snapshot
    where snapshot.user_id = any(user_ids)
      and snapshot.kad_ratio is not null
      and snapshot.period_end <= now()
      and snapshot.period_end >= now() - make_interval(
        days => (active_config.config_json ->> 'skillFreshnessDays')::integer
      )
    order by snapshot.user_id, snapshot.period_end desc, snapshot.created_at desc
  )
  select count(*) into skill_member_count from skills;

  with skills as (
    select distinct on (snapshot.user_id)
      snapshot.user_id, snapshot.kad_ratio
    from public.player_skill_snapshots snapshot
    where snapshot.user_id = any(user_ids)
      and snapshot.kad_ratio is not null
      and snapshot.period_end <= now()
      and snapshot.period_end >= now() - make_interval(
        days => (active_config.config_json ->> 'skillFreshnessDays')::integer
      )
    order by snapshot.user_id, snapshot.period_end desc, snapshot.created_at desc
  ),
  pairs as (
    select abs(left_skill.kad_ratio - right_skill.kad_ratio) as distance
    from skills left_skill
    join skills right_skill on left_skill.user_id < right_skill.user_id
  )
  select case when count(*) = 0 then null
    else least(100, greatest(0, 100 - avg(distance) * 20)) end
  into skill_score
  from pairs;

  with skills as (
    select distinct on (snapshot.user_id)
      snapshot.user_id, snapshot.period_end
    from public.player_skill_snapshots snapshot
    where snapshot.user_id = any(user_ids)
      and snapshot.kad_ratio is not null
      and snapshot.period_end <= now()
      and snapshot.period_end >= now() - make_interval(
        days => (active_config.config_json ->> 'skillFreshnessDays')::integer
      )
    order by snapshot.user_id, snapshot.period_end desc, snapshot.created_at desc
  )
  select coalesce(avg(
    greatest(0, 1 - extract(epoch from (now() - skills.period_end))
      / ((active_config.config_json ->> 'skillFreshnessDays')::integer * 86400))
  ), 0) * count(*) / 5.0 * 0.6
  into skill_confidence
  from skills;

  if rank_score is not null then
    available_weight := available_weight + rank_weight;
    weighted_score := weighted_score + rank_score * rank_weight;
    weighted_confidence := weighted_confidence + rank_confidence * rank_weight;
  else
    missing_components := missing_components || jsonb_build_array('rank');
  end if;
  if skill_score is not null then
    available_weight := available_weight + skill_weight;
    weighted_score := weighted_score + skill_score * skill_weight;
    weighted_confidence := weighted_confidence + skill_confidence * skill_weight;
  else
    missing_components := missing_components || jsonb_build_array('skill');
  end if;
  if role_score is not null then
    available_weight := available_weight + role_weight;
    weighted_score := weighted_score + role_score * role_weight;
    weighted_confidence := weighted_confidence + (role_score / 100.0) * role_weight;
  else
    missing_components := missing_components || jsonb_build_array('role');
  end if;
  if available_weight > 0 then
    total_score := weighted_score / available_weight;
    score_confidence := least(1, weighted_confidence / available_weight);
  end if;

  return base_quality || jsonb_build_object(
    'rankScore', rank_score,
    'rankConfidence', rank_confidence,
    'rankMemberCount', rank_member_count,
    'skillScore', skill_score,
    'skillConfidence', skill_confidence,
    'skillMemberCount', skill_member_count,
    'totalScore', total_score,
    'scoreConfidence', score_confidence,
    'missingComponents', missing_components
  );
end;
$$;

create or replace function public.match_waiting_queues()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_queue_ids uuid[];
  selected_quality jsonb;
  team_leader_user_id uuid;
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
      from (
        select source_queue.*
        from public.matching_queue source_queue
        where source_queue.status = 'WAITING'
          and source_queue.expires_at > now()
        order by source_queue.created_at, source_queue.id
        limit coalesce((
          select (config.config_json ->> 'candidateWindow')::integer
          from public.matching_configurations config
          where config.config_key = 'smart_matching' and config.is_active
          order by config.version desc limit 1
        ), 16)
      ) queue
      where exists (
        select 1
        from public.matching_queue_members member
        where member.queue_id = queue.id
          and member.membership_status = 'ACTIVE'
        group by member.queue_id
        having count(*) = queue.member_count
      )
    ),
    combinations(queue_ids, total_members, last_order, unit_count, oldest_created) as (
      select array[unit.id]::uuid[], unit.member_count, unit.unit_order, 1, unit.created_at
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
    ),
    scored_teams as (
      select
        team.queue_ids,
        team.oldest_created,
        team.unit_count,
        public.score_matching_candidate(team.queue_ids) as quality
      from exact_teams team
    ),
    best_score as (
      select max((team.quality ->> 'totalScore')::numeric) as score
      from scored_teams team
      where (team.quality ->> 'eligible')::boolean
        and team.quality ->> 'totalScore' is not null
    ),
    fairness_window as (
      select coalesce(
        (select (config.config_json ->> 'fairnessTolerance')::numeric
          from public.matching_configurations config
          where config.config_key = 'smart_matching' and config.is_active
          order by config.version desc limit 1),
        0
      ) as tolerance
    )
    select team.queue_ids, team.quality
    into selected_queue_ids, selected_quality
    from scored_teams team
    cross join best_score best
    cross join fairness_window fairness
    where (team.quality ->> 'eligible')::boolean
      and team.quality ->> 'totalScore' is not null
      and (team.quality ->> 'totalScore')::numeric >= best.score - fairness.tolerance
    order by team.oldest_created, (team.quality ->> 'totalScore')::numeric desc,
      team.unit_count desc, team.queue_ids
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
      selected_quality := null;
      continue;
    end if;

    select count(*) into selected_member_count
    from public.matching_queue_members member
    where member.queue_id = any(selected_queue_ids)
      and member.membership_status = 'ACTIVE';
    if selected_member_count <> 5 then
      selected_queue_ids := null;
      selected_quality := null;
      continue;
    end if;

    select coalesce(party.leader_id, member.user_id)
    into team_leader_user_id
    from public.matching_queue_members member
    join public.matching_queue queue on queue.id = member.queue_id
    left join public.parties party
      on queue.queue_type = 'PARTY' and party.id = queue.party_id
    where member.queue_id = any(selected_queue_ids)
      and member.membership_status = 'ACTIVE'
    order by (queue.queue_type = 'PARTY') desc, queue.created_at, member.created_at, member.user_id
    limit 1;

    new_match_code := substr(upper(replace(pg_catalog.gen_random_uuid()::text, '-', '')), 1, 12);
    insert into public.matches (
      match_code, team_leader_user_id, invite_owner_user_id, expires_at
    ) values (
      new_match_code, team_leader_user_id, team_leader_user_id, now() + interval '2 hours'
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

    insert into public.match_quality_snapshots (
      match_id, matching_config_id, competitive_rule_set_id, rank_score,
      skill_score, role_score, total_score, score_confidence,
      role_relaxation_stage, compatibility_status, explanation_json, input_snapshot_json
    ) values (
      new_match_id,
      (selected_quality ->> 'configurationId')::uuid,
      nullif(selected_quality ->> 'competitiveRuleSetId', '')::uuid,
      nullif(selected_quality ->> 'rankScore', '')::numeric,
      nullif(selected_quality ->> 'skillScore', '')::numeric,
      nullif(selected_quality ->> 'roleScore', '')::numeric,
      nullif(selected_quality ->> 'totalScore', '')::numeric,
      coalesce(nullif(selected_quality ->> 'scoreConfidence', '')::numeric, 0),
      selected_quality ->> 'roleRelaxationStage',
      selected_quality ->> 'compatibilityStatus',
      jsonb_build_object(
        'summary', 'Candidate selected using self-reported Rank, KDA and role preferences with queue age as a fairness tie-breaker.',
        'components', jsonb_build_object(
          'rank', jsonb_build_object('score', selected_quality -> 'rankScore', 'label', 'Rank similarity estimate'),
          'skill', jsonb_build_object('score', selected_quality -> 'skillScore', 'label', 'Self-reported KDA similarity estimate'),
          'role', jsonb_build_object('score', selected_quality -> 'roleScore', 'label', 'Role preference fit')
        ),
        'roleRelaxationStage', selected_quality ->> 'roleRelaxationStage',
        'competitiveCompatibility', selected_quality ->> 'compatibilityStatus',
        'missingComponents', selected_quality -> 'missingComponents'
      ),
      jsonb_build_object(
        'rankMembersWithFreshData', selected_quality -> 'rankMemberCount',
        'skillMembersWithFreshData', selected_quality -> 'skillMemberCount',
        'roleComposition', selected_quality -> 'roleComposition',
        'roleAssignments', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'role', assignment ->> 'role',
            'preferencePriority', assignment -> 'preferencePriority'
          )), '[]'::jsonb)
          from jsonb_array_elements(selected_quality -> 'roleAssignments') assignment
        ),
        'queueWaitSeconds', selected_quality -> 'waitSeconds',
        'missingComponents', selected_quality -> 'missingComponents'
      )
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
    selected_quality := null;
    team_leader_user_id := null;
  end loop;

  return jsonb_build_object('matches', matches_created);
end;
$$;

revoke all on function public.score_matching_candidate(uuid[]) from public, anon, authenticated;
grant execute on function public.match_waiting_queues() to service_role;

notify pgrst, 'reload schema';
