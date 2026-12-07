create function public.rank_tier_index(p_rank_tier text)
returns smallint
language sql
immutable
set search_path = ''
as $$
  select case lower(regexp_replace(trim(coalesce(p_rank_tier, '')), '\s+', ' ', 'g'))
    when 'iron 1' then 0 when 'iron 2' then 1 when 'iron 3' then 2
    when 'bronze 1' then 3 when 'bronze 2' then 4 when 'bronze 3' then 5
    when 'silver 1' then 6 when 'silver 2' then 7 when 'silver 3' then 8
    when 'gold 1' then 9 when 'gold 2' then 10 when 'gold 3' then 11
    when 'platinum 1' then 12 when 'platinum 2' then 13 when 'platinum 3' then 14
    when 'diamond 1' then 15 when 'diamond 2' then 16 when 'diamond 3' then 17
    when 'ascendant 1' then 18 when 'ascendant 2' then 19 when 'ascendant 3' then 20
    when 'immortal 1' then 21 when 'immortal 2' then 22 when 'immortal 3' then 23
    when 'radiant' then 24
    else null
  end::smallint;
$$;

revoke all on function public.rank_tier_index(text) from public, anon, authenticated;

alter table public.player_rank_snapshots
  add column rank_tier_index smallint,
  add column verification_status text not null default 'SELF_REPORTED'
    check (verification_status in ('SELF_REPORTED', 'RIOT_VERIFIED')),
  add column verified_at timestamptz;

update public.player_rank_snapshots
set rank_tier_index = public.rank_tier_index(rank_tier),
    verification_status = 'SELF_REPORTED',
    verified_at = null;

create index player_rank_snapshots_matching_idx
  on public.player_rank_snapshots (user_id, recorded_at desc, rank_tier_index);

create function public.guard_self_reported_rank_snapshot()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.rank_tier_index := public.rank_tier_index(new.rank_tier);
  new.verification_status := 'SELF_REPORTED';
  new.verified_at := null;
  new.recorded_at := now();
  return new;
end;
$$;

create trigger player_rank_snapshot_self_report_guard
  before insert or update on public.player_rank_snapshots
  for each row execute function public.guard_self_reported_rank_snapshot();

revoke all on function public.guard_self_reported_rank_snapshot() from public, anon, authenticated;

drop function public.save_player_profile(text, text, text, text, text, smallint);

create function public.save_player_profile(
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
  if p_main_role not in ('duelist', 'controller', 'initiator', 'sentinel')
    or p_secondary_role not in ('duelist', 'controller', 'initiator', 'sentinel')
    or p_main_role = p_secondary_role
    or (p_tertiary_role is not null and (
      p_tertiary_role not in ('duelist', 'controller', 'initiator', 'sentinel')
      or p_tertiary_role in (p_main_role, p_secondary_role)
    )) then
    raise exception using errcode = 'P0001', message = 'INVALID_ROLE_PREFERENCES';
  end if;
  if (p_rank_tier is null) <> (p_rank_rr is null)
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
  values (current_user_id, p_main_role, 1), (current_user_id, p_secondary_role, 2);
  if p_tertiary_role is not null then
    insert into public.player_role_preferences (user_id, role_id, preference_order)
    values (current_user_id, p_tertiary_role, 3);
  end if;

  if p_rank_tier is not null then
    insert into public.player_rank_snapshots (user_id, rank_tier, rr)
    values (current_user_id, trim(p_rank_tier), p_rank_rr);
  end if;
end;
$$;

revoke all on function public.save_player_profile(text, text, text, text, text, smallint, text) from public, anon;
grant execute on function public.save_player_profile(text, text, text, text, text, smallint, text) to authenticated;

create table public.player_skill_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  kills_avg numeric(7, 2) check (kills_avg >= 0),
  deaths_avg numeric(7, 2) check (deaths_avg >= 0),
  assists_avg numeric(7, 2) check (assists_avg >= 0),
  kd_ratio numeric(7, 3) check (kd_ratio >= 0),
  kad_ratio numeric(7, 3) check (kad_ratio >= 0),
  win_rate numeric(5, 4) check (win_rate between 0 and 1),
  headshot_rate numeric(5, 4) check (headshot_rate between 0 and 1),
  acs numeric(7, 2) check (acs >= 0),
  match_count integer not null check (match_count > 0),
  period_start timestamptz not null,
  period_end timestamptz not null,
  data_source text not null check (data_source in ('USER_PROVIDED', 'PLATFORM_AGGREGATE')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (period_end >= period_start),
  check (
    kills_avg is not null or deaths_avg is not null or assists_avg is not null
    or kd_ratio is not null or kad_ratio is not null or win_rate is not null
    or headshot_rate is not null or acs is not null
  )
);

create index player_skill_snapshots_user_created_idx
  on public.player_skill_snapshots (user_id, created_at desc);
create index player_skill_snapshots_cohort_idx
  on public.player_skill_snapshots (period_end desc, match_count);

create function public.guard_user_provided_skill_snapshot()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.period_end > now() then
    raise exception using errcode = 'P0001', message = 'SKILL_PERIOD_END_FUTURE';
  end if;
  if new.data_source <> 'USER_PROVIDED' or new.verified_at is not null then
    raise exception using errcode = 'P0001', message = 'INVALID_SKILL_SNAPSHOT_SOURCE';
  end if;
  return new;
end;
$$;

create trigger player_skill_snapshot_source_guard
  before insert or update on public.player_skill_snapshots
  for each row execute function public.guard_user_provided_skill_snapshot();

revoke all on function public.guard_user_provided_skill_snapshot() from public, anon, authenticated;

create table public.player_skill_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  skill_score numeric(5, 2) not null check (skill_score between 0 and 100),
  confidence_score numeric(4, 3) not null check (confidence_score between 0 and 1),
  scoring_version text not null,
  source_snapshot_id uuid not null references public.player_skill_snapshots (id) on delete restrict,
  calculated_at timestamptz not null default now()
);

create index player_skill_scores_user_calculated_idx
  on public.player_skill_scores (user_id, calculated_at desc);

create table public.matching_configurations (
  id uuid primary key default gen_random_uuid(),
  config_key text not null,
  version integer not null check (version > 0),
  config_json jsonb not null,
  is_active boolean not null default false,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (config_key, version)
);

create unique index matching_configurations_one_active_idx
  on public.matching_configurations (config_key) where is_active;

insert into public.matching_configurations (config_key, version, config_json, is_active)
values (
  'smart_matching',
  1,
  '{
    "weights": {"rank": 0.40, "skill": 0.35, "role": 0.25},
    "skillMetricWeights": {"acs": 0.30, "kad": 0.20, "win_rate": 0.20, "headshot_rate": 0.10, "kd": 0.10},
    "roleComposition": {"duelist": 2, "controller": 1, "initiator": 1, "sentinel": 1},
    "roleRelaxation": [
      {"afterSeconds": 0, "stage": "STRICT"},
      {"afterSeconds": 30, "stage": "FLEXIBLE"},
      {"afterSeconds": 60, "stage": "EXPANDED"},
      {"afterSeconds": 90, "stage": "ROLE_RELAXED"},
      {"afterSeconds": 120, "stage": "OPEN"}
    ],
    "rankFreshnessDays": 30,
    "skillFreshnessDays": 90,
    "minimumSkillMatches": 10,
    "minimumSkillCohort": 20,
    "candidateWindow": 16,
    "fairnessTolerance": 5,
    "requireCompetitiveCompatibility": false
  }'::jsonb,
  true
);

create table public.competitive_rule_sets (
  id uuid primary key default gen_random_uuid(),
  rule_version text not null,
  region text check (region in ('AMER', 'EU', 'AP', 'KR')),
  rules_json jsonb not null,
  source_url text not null,
  verified_at timestamptz,
  effective_from timestamptz not null,
  effective_until timestamptz,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  check (effective_until is null or effective_until > effective_from)
);

create unique index competitive_rule_sets_one_active_idx
  on public.competitive_rule_sets (coalesce(region, 'GLOBAL')) where is_active;
create index competitive_rule_sets_active_idx
  on public.competitive_rule_sets (is_active, effective_from desc);

create table public.match_quality_snapshots (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches (id) on delete cascade,
  matching_config_id uuid not null references public.matching_configurations (id) on delete restrict,
  competitive_rule_set_id uuid references public.competitive_rule_sets (id) on delete set null,
  rank_score numeric(5, 2) check (rank_score between 0 and 100),
  skill_score numeric(5, 2) check (skill_score between 0 and 100),
  role_score numeric(5, 2) check (role_score between 0 and 100),
  total_score numeric(5, 2) check (total_score between 0 and 100),
  score_confidence numeric(4, 3) not null check (score_confidence between 0 and 1),
  role_relaxation_stage text not null check (
    role_relaxation_stage in ('STRICT', 'FLEXIBLE', 'EXPANDED', 'ROLE_RELAXED', 'OPEN')
  ),
  compatibility_status text not null check (
    compatibility_status in ('COMPATIBLE', 'INCOMPATIBLE', 'UNKNOWN', 'NEEDS_REVIEW')
  ),
  explanation_json jsonb not null default '{}'::jsonb,
  input_snapshot_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index match_quality_snapshots_match_idx
  on public.match_quality_snapshots (match_id, created_at desc);

create function public.score_matching_candidate(p_queue_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  active_config public.matching_configurations%rowtype;
  user_ids uuid[];
  oldest_queue_at timestamptz;
  wait_seconds integer;
  relaxation_stage text;
  rank_score numeric;
  rank_confidence numeric := 0;
  rank_member_count integer := 0;
  skill_score numeric;
  skill_confidence numeric := 0;
  skill_member_count integer := 0;
  role_score numeric;
  role_assignments jsonb := '[]'::jsonb;
  total_score numeric;
  score_confidence numeric;
  available_weight numeric := 0;
  weighted_score numeric := 0;
  weighted_confidence numeric := 0;
  missing_components jsonb := '[]'::jsonb;
  compatibility_status text := 'UNKNOWN';
  compatibility_rule_id uuid;
  eligible boolean;
  role_max_priority integer;
  role_allows_unlisted boolean;
  role_unlisted_score integer;
  team_role_composition jsonb;
begin
  select * into active_config
  from public.matching_configurations config
  where config.config_key = 'smart_matching' and config.is_active
  order by config.version desc limit 1;
  if active_config.id is null then
    return jsonb_build_object('eligible', false, 'reason', 'MATCHING_CONFIG_UNAVAILABLE');
  end if;

  select array_agg(member.user_id order by member.user_id), min(queue.created_at)
  into user_ids, oldest_queue_at
  from public.matching_queue queue
  join public.matching_queue_members member on member.queue_id = queue.id
  where queue.id = any(p_queue_ids)
    and queue.status = 'WAITING'
    and member.membership_status = 'ACTIVE';
  if coalesce(cardinality(user_ids), 0) <> 5
    or (select count(distinct user_id) from unnest(user_ids) users(user_id)) <> 5 then
    return jsonb_build_object('eligible', false, 'reason', 'TEAM_SIZE_INVALID');
  end if;

  wait_seconds := greatest(0, floor(extract(epoch from (now() - oldest_queue_at)))::integer);
  select stage.value ->> 'stage' into relaxation_stage
  from jsonb_array_elements(active_config.config_json -> 'roleRelaxation') stage(value)
  where (stage.value ->> 'afterSeconds')::integer <= wait_seconds
  order by (stage.value ->> 'afterSeconds')::integer desc
  limit 1;
  relaxation_stage := coalesce(relaxation_stage, 'STRICT');

  role_max_priority := case relaxation_stage
    when 'STRICT' then 1
    when 'FLEXIBLE' then 2
    when 'EXPANDED' then 3
    when 'ROLE_RELAXED' then 3
    else 3
  end;
  role_allows_unlisted := relaxation_stage in ('ROLE_RELAXED', 'OPEN');
  role_unlisted_score := case relaxation_stage when 'ROLE_RELAXED' then 25 else 0 end;

  with ranks as (
    select distinct on (snapshot.user_id)
      snapshot.user_id,
      snapshot.rank_tier,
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
  select count(*)
  into rank_member_count
  from ranks;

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
  ),
  pairs as (
    select
      left_rank.user_id as left_user,
      right_rank.user_id as right_user,
      abs(left_rank.rank_tier_index - right_rank.rank_tier_index)::numeric
        + case when left_rank.rank_tier_index = right_rank.rank_tier_index
          then abs(left_rank.rr - right_rank.rr) / 100.0 else 0 end as distance
    from ranks left_rank
    join ranks right_rank on left_rank.user_id < right_rank.user_id
  )
  select case when count(*) = 0 then null else
      greatest(0, 100 - 100 * avg(distance) / 25)
    end
  into rank_score
  from pairs;

  if rank_score is not null then
    rank_confidence := (rank_member_count::numeric / 5)
      * coalesce((
        select avg(
          greatest(0, 1 - extract(epoch from (now() - snapshot.recorded_at))
            / ((active_config.config_json ->> 'rankFreshnessDays')::integer * 86400))
          * case snapshot.verification_status when 'RIOT_VERIFIED' then 1 else 0.6 end
        )
        from (
          select distinct on (rank.user_id) rank.recorded_at, rank.verification_status
          from public.player_rank_snapshots rank
          where rank.user_id = any(user_ids)
            and rank.rank_tier_index is not null
          order by rank.user_id, rank.recorded_at desc
        ) snapshot
      ), 0);
  end if;

  with skills as (
    select distinct on (score.user_id)
      score.user_id, score.skill_score, score.confidence_score
    from public.player_skill_scores score
    join public.player_skill_snapshots source_snapshot
      on source_snapshot.id = score.source_snapshot_id
    where score.user_id = any(user_ids)
      and source_snapshot.period_end >= now() - make_interval(
        days => (active_config.config_json ->> 'skillFreshnessDays')::integer
      )
      and source_snapshot.period_end <= now()
    order by score.user_id, score.calculated_at desc
  ),
  pairs as (
    select abs(left_score.skill_score - right_score.skill_score) as distance
    from skills left_score
    join skills right_score on left_score.user_id < right_score.user_id
  )
  select
    count(distinct skills.user_id),
    case when (select count(*) from pairs) = 0 then null
      else greatest(0, 100 - (select avg(distance) from pairs)) end,
    coalesce(avg(skills.confidence_score), 0)
  into skill_member_count, skill_score, skill_confidence
  from skills;
  if skill_member_count > 0 then
    skill_confidence := skill_confidence * skill_member_count / 5.0;
  end if;

  select jsonb_object_agg(requirement.role_id, requirement.required_count)
  into team_role_composition
  from public.party_role_requirements requirement
  where requirement.party_id = (
    select queue.party_id
    from public.matching_queue queue
    where queue.id = any(p_queue_ids)
      and queue.queue_type = 'PARTY'
    order by queue.created_at, queue.id
    limit 1
  );
  team_role_composition := coalesce(
    team_role_composition,
    active_config.config_json -> 'roleComposition'
  );

  with recursive
  slots as (
    select
      row_number() over (order by composition.key, generated.slot)::integer as slot_index,
      composition.key as role_id
    from jsonb_each_text(team_role_composition) composition
    cross join lateral generate_series(1, composition.value::integer) generated(slot)
  ),
  players as (
    select user_id, row_number() over (order by user_id)::integer as player_index
    from unnest(user_ids) users(user_id)
  ),
  assignments(player_index, used_slots, points, assigned_roles) as (
    select
      player.player_index,
      array[slot.slot_index],
      case
        when preference.preference_order = 1 then 100
        when preference.preference_order = 2 then 75
        when preference.preference_order = 3 then 50
        else role_unlisted_score
      end,
      jsonb_build_array(jsonb_build_object(
        'userId', player.user_id,
        'role', slot.role_id,
        'preferencePriority', preference.preference_order
      ))
    from players player
    cross join slots slot
    left join lateral (
      select preference_order
      from public.player_role_preferences preference
      where preference.user_id = player.user_id and preference.role_id = slot.role_id
      order by preference_order limit 1
    ) preference on true
    where player.player_index = 1
      and (
        (preference.preference_order is not null and preference.preference_order <= role_max_priority)
        or (preference.preference_order is null and role_allows_unlisted)
      )

    union all

    select
      player.player_index,
      assignment.used_slots || slot.slot_index,
      assignment.points + case
        when preference.preference_order = 1 then 100
        when preference.preference_order = 2 then 75
        when preference.preference_order = 3 then 50
        else role_unlisted_score
      end,
      assignment.assigned_roles || jsonb_build_array(jsonb_build_object(
        'userId', player.user_id,
        'role', slot.role_id,
        'preferencePriority', preference.preference_order
      ))
    from assignments assignment
    join players player on player.player_index = assignment.player_index + 1
    cross join slots slot
    left join lateral (
      select preference_order
      from public.player_role_preferences preference
      where preference.user_id = player.user_id and preference.role_id = slot.role_id
      order by preference_order limit 1
    ) preference on true
    where not slot.slot_index = any(assignment.used_slots)
      and (
        (preference.preference_order is not null and preference.preference_order <= role_max_priority)
        or (preference.preference_order is null and role_allows_unlisted)
      )
  )
  select assignment.points / 5.0, assignment.assigned_roles
  into role_score, role_assignments
  from assignments assignment
  where assignment.player_index = 5
  order by assignment.points desc, assignment.assigned_roles::text
  limit 1;

  select rule.id into compatibility_rule_id
  from public.competitive_rule_sets rule
  where rule.is_active
    and (rule.region is null or rule.region = (
      select profile.region
      from public.player_profiles profile
      where profile.user_id = user_ids[1]
    ))
    and rule.effective_from <= now()
    and (rule.effective_until is null or rule.effective_until > now())
    and rule.verified_at is not null
    and rule.source_url like 'https://%'
  order by (rule.region is not null) desc, rule.effective_from desc
  limit 1;
  if compatibility_rule_id is not null then
    compatibility_status := 'NEEDS_REVIEW';
  end if;

  if rank_score is null then
    missing_components := missing_components || jsonb_build_array('rank');
  else
    available_weight := available_weight + (active_config.config_json #>> '{weights,rank}')::numeric;
    weighted_score := weighted_score + rank_score * (active_config.config_json #>> '{weights,rank}')::numeric;
    weighted_confidence := weighted_confidence
      + rank_confidence * (active_config.config_json #>> '{weights,rank}')::numeric;
  end if;
  if skill_score is null then
    missing_components := missing_components || jsonb_build_array('skill');
  else
    available_weight := available_weight + (active_config.config_json #>> '{weights,skill}')::numeric;
    weighted_score := weighted_score + skill_score * (active_config.config_json #>> '{weights,skill}')::numeric;
    weighted_confidence := weighted_confidence
      + skill_confidence * (active_config.config_json #>> '{weights,skill}')::numeric;
  end if;
  if role_score is null then
    missing_components := missing_components || jsonb_build_array('role');
  else
    available_weight := available_weight + (active_config.config_json #>> '{weights,role}')::numeric;
    weighted_score := weighted_score + role_score * (active_config.config_json #>> '{weights,role}')::numeric;
    weighted_confidence := weighted_confidence
      + (role_score / 100.0) * (active_config.config_json #>> '{weights,role}')::numeric;
  end if;
  if available_weight > 0 then
    total_score := weighted_score / available_weight;
    score_confidence := least(1, weighted_confidence / available_weight);
  else
    score_confidence := 0;
  end if;

  eligible := role_score is not null
    and (
      not coalesce((active_config.config_json ->> 'requireCompetitiveCompatibility')::boolean, true)
      or compatibility_status = 'COMPATIBLE'
    );
  return jsonb_build_object(
    'eligible', eligible,
    'configurationId', active_config.id,
    'competitiveRuleSetId', compatibility_rule_id,
    'compatibilityStatus', compatibility_status,
    'rankScore', rank_score,
    'rankConfidence', rank_confidence,
    'rankMemberCount', rank_member_count,
    'skillScore', skill_score,
    'skillConfidence', skill_confidence,
    'skillMemberCount', skill_member_count,
    'roleScore', role_score,
    'roleAssignments', role_assignments,
    'roleComposition', team_role_composition,
    'totalScore', total_score,
    'scoreConfidence', score_confidence,
    'missingComponents', missing_components,
    'roleRelaxationStage', relaxation_stage,
    'waitSeconds', wait_seconds
  );
end;
$$;

revoke all on function public.score_matching_candidate(uuid[]) from public, anon, authenticated;

create or replace function public.match_waiting_queues()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_queue_ids uuid[];
  selected_quality jsonb;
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
      where queue.status = 'WAITING'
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
      selected_quality := null;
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
        'summary', 'Candidate selected using available rank, skill and role signals with queue age as a fairness tie-breaker.',
        'components', jsonb_build_object(
          'rank', jsonb_build_object('score', selected_quality -> 'rankScore', 'label', 'Rank similarity estimate'),
          'skill', jsonb_build_object('score', selected_quality -> 'skillScore', 'label', 'Estimated platform skill similarity'),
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
    selected_invite := null;
  end loop;

  return jsonb_build_object('matches', matches_created);
end;
$$;

create function public.tick_matching_worker()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_run timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(827341926);
  select run.last_started_at into previous_run
  from public.matching_worker_runs run
  where run.worker_key = 'global'
  for update;
  if previous_run is not null and previous_run > now() - interval '4 seconds' then
    return;
  end if;
  insert into public.matching_worker_runs (worker_key, last_started_at)
  values ('global', now())
  on conflict (worker_key) do update set last_started_at = excluded.last_started_at;
  perform public.match_waiting_queues();
end;
$$;

revoke all on function public.tick_matching_worker() from public, anon, authenticated;

create or replace function public.get_my_matching_state()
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
  perform public.tick_matching_worker();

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

create table public.matching_worker_runs (
  worker_key text primary key,
  last_started_at timestamptz not null
);

alter table public.matching_worker_runs enable row level security;
revoke all on table public.matching_worker_runs from public, anon, authenticated;

create table public.player_skill_recalculation_requests (
  user_id uuid not null references public.users (id) on delete cascade,
  requested_at timestamptz not null default now()
);

create index player_skill_recalculation_requests_user_time_idx
  on public.player_skill_recalculation_requests (user_id, requested_at desc);

alter table public.player_skill_snapshots enable row level security;
alter table public.player_skill_scores enable row level security;
alter table public.matching_configurations enable row level security;
alter table public.competitive_rule_sets enable row level security;
alter table public.match_quality_snapshots enable row level security;
alter table public.player_skill_recalculation_requests enable row level security;

revoke all on table public.player_skill_snapshots, public.player_skill_scores,
  public.matching_configurations, public.competitive_rule_sets,
  public.match_quality_snapshots, public.player_skill_recalculation_requests
  from public, anon, authenticated;

create policy "Players can read their skill snapshots"
  on public.player_skill_snapshots for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Players can add their own skill snapshots"
  on public.player_skill_snapshots for insert to authenticated
  with check (user_id = (select auth.uid()) and data_source = 'USER_PROVIDED' and verified_at is null);
create policy "Players can read their skill score history"
  on public.player_skill_scores for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Authenticated users can read active matching configuration"
  on public.matching_configurations for select to authenticated
  using (is_active);
create policy "Authenticated users can read active competitive rules"
  on public.competitive_rule_sets for select to authenticated
  using (is_active);
create policy "Match members can read their quality explanation"
  on public.match_quality_snapshots for select to authenticated
  using (public.is_match_member(match_id));

grant select, insert on public.player_skill_snapshots to authenticated;
grant select on public.player_skill_scores, public.matching_configurations,
  public.competitive_rule_sets, public.match_quality_snapshots to authenticated;

create function public.recalculate_my_skill_score()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_snapshot public.player_skill_snapshots%rowtype;
  active_config public.matching_configurations%rowtype;
  metric_entry record;
  target_value numeric;
  cohort_size integer;
  below_count integer;
  equal_count integer;
  metric_score numeric;
  weighted_sum numeric := 0;
  available_weight numeric := 0;
  component_count integer := 0;
  metric_count integer := 0;
  score_value numeric;
  confidence_value numeric;
  source_id uuid;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(current_user_id::text, 2)
  );
  delete from public.player_skill_recalculation_requests
  where requested_at < now() - interval '1 hour';
  if (
    select count(*) from public.player_skill_recalculation_requests
    where user_id = current_user_id
  ) >= 10 then
    raise exception using errcode = 'P0001', message = 'SKILL_RECALCULATION_RATE_LIMITED';
  end if;
  insert into public.player_skill_recalculation_requests (user_id) values (current_user_id);

  select * into active_config
  from public.matching_configurations
  where config_key = 'smart_matching' and is_active
  order by version desc limit 1;
  if not found then
    raise exception using errcode = 'P0001', message = 'MATCHING_CONFIG_UNAVAILABLE';
  end if;
  select * into target_snapshot
  from public.player_skill_snapshots
  where user_id = current_user_id
  order by created_at desc limit 1;
  if not found then
    return jsonb_build_object('score', null, 'confidence', 0, 'reason', 'SKILL_SNAPSHOT_REQUIRED');
  end if;

  select count(*) into metric_count
  from jsonb_each(active_config.config_json -> 'skillMetricWeights');
  for metric_entry in
    select key, value::text::numeric as weight
    from jsonb_each(active_config.config_json -> 'skillMetricWeights')
  loop
    target_value := case metric_entry.key
      when 'acs' then target_snapshot.acs
      when 'kad' then target_snapshot.kad_ratio
      when 'win_rate' then target_snapshot.win_rate
      when 'headshot_rate' then target_snapshot.headshot_rate
      when 'kd' then target_snapshot.kd_ratio
      else null
    end;
    if target_value is null then continue; end if;

    with latest_snapshots as (
      select distinct on (snapshot.user_id)
        snapshot.user_id,
        case metric_entry.key
          when 'acs' then snapshot.acs
          when 'kad' then snapshot.kad_ratio
          when 'win_rate' then snapshot.win_rate
          when 'headshot_rate' then snapshot.headshot_rate
          when 'kd' then snapshot.kd_ratio
          else null
        end as value
      from public.player_skill_snapshots snapshot
      where snapshot.match_count >= (active_config.config_json ->> 'minimumSkillMatches')::integer
        and snapshot.period_end <= now()
        and snapshot.period_end >= now() - make_interval(
          days => (active_config.config_json ->> 'skillFreshnessDays')::integer
        )
      order by snapshot.user_id, snapshot.created_at desc
    )
    select count(*), count(*) filter (where value < target_value),
      count(*) filter (where value = target_value)
    into cohort_size, below_count, equal_count
    from latest_snapshots
    where value is not null;

    if cohort_size < (active_config.config_json ->> 'minimumSkillCohort')::integer then
      continue;
    end if;
    metric_score := 100 * (below_count + equal_count / 2.0) / cohort_size;
    weighted_sum := weighted_sum + metric_score * metric_entry.weight;
    available_weight := available_weight + metric_entry.weight;
    component_count := component_count + 1;
  end loop;

  if available_weight = 0 or component_count < 2
    or target_snapshot.match_count < (active_config.config_json ->> 'minimumSkillMatches')::integer
    or target_snapshot.period_end > now()
    or target_snapshot.period_end < now() - make_interval(
      days => (active_config.config_json ->> 'skillFreshnessDays')::integer
    ) then
    return jsonb_build_object(
      'score', null, 'confidence', 0,
      'reason', 'INSUFFICIENT_FRESH_COMPARABLE_COHORT'
    );
  end if;

  score_value := weighted_sum / available_weight;
  confidence_value := least(
    1,
    target_snapshot.match_count::numeric
      / ((active_config.config_json ->> 'minimumSkillMatches')::integer * 4)
  ) * (component_count::numeric / metric_count)
    * greatest(0, 1 - extract(epoch from (now() - target_snapshot.period_end))
      / ((active_config.config_json ->> 'skillFreshnessDays')::integer * 86400))
    * case target_snapshot.data_source when 'PLATFORM_AGGREGATE' then 1 else 0.6 end;

  insert into public.player_skill_scores (
    user_id, skill_score, confidence_score, scoring_version, source_snapshot_id
  ) values (
    current_user_id, round(score_value, 2), round(confidence_value, 3),
    'empirical-percentile-v1', target_snapshot.id
  )
  returning id into source_id;
  return jsonb_build_object(
    'score', round(score_value, 2),
    'confidence', round(confidence_value, 3),
    'sampleMatches', target_snapshot.match_count,
    'dataSource', target_snapshot.data_source,
    'scoreId', source_id
  );
end;
$$;

revoke all on function public.recalculate_my_skill_score() from public, anon;
grant execute on function public.recalculate_my_skill_score() to authenticated;

create function public.get_matching_compatibility(p_user_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  active_rules public.competitive_rule_sets%rowtype;
  missing_users integer;
  rank_freshness_days integer;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  select (config.config_json ->> 'rankFreshnessDays')::integer into rank_freshness_days
  from public.matching_configurations config
  where config.config_key = 'smart_matching' and config.is_active
  order by config.version desc limit 1;
  rank_freshness_days := coalesce(rank_freshness_days, 30);
  if p_user_ids is null or cardinality(p_user_ids) = 0
    or not current_user_id = any(p_user_ids) then
    raise exception using errcode = 'P0001', message = 'COMPATIBILITY_REQUEST_INVALID';
  end if;
  if cardinality(p_user_ids) > 5 then
    raise exception using errcode = 'P0001', message = 'COMPATIBILITY_TEAM_SIZE_INVALID';
  end if;
  if exists (
    select 1
    from unnest(p_user_ids) target(user_id)
    where target.user_id <> current_user_id
      and not exists (
        select 1 from public.party_members own
        join public.party_members teammate on teammate.party_id = own.party_id
        where own.user_id = current_user_id and own.membership_status = 'ACTIVE'
          and teammate.user_id = target.user_id and teammate.membership_status = 'ACTIVE'
      )
  ) then
    raise exception using errcode = 'P0001', message = 'COMPATIBILITY_ACCESS_DENIED';
  end if;

  select * into active_rules
  from public.competitive_rule_sets
  where is_active and (region is null or region = (
    select profile.region from public.player_profiles profile where profile.user_id = current_user_id
  ))
    and effective_from <= now()
    and (effective_until is null or effective_until > now())
    and verified_at is not null
    and source_url like 'https://%'
  order by (region is not null) desc, effective_from desc
  limit 1;

  select count(*) into missing_users
  from unnest(p_user_ids) target(user_id)
  where not exists (
    select 1
    from public.player_rank_snapshots snapshot
    where snapshot.user_id = target.user_id
      and snapshot.rank_tier_index is not null
      and snapshot.verification_status in ('SELF_REPORTED', 'RIOT_VERIFIED')
      and snapshot.recorded_at <= now()
      and snapshot.recorded_at >= now() - make_interval(days => rank_freshness_days)
    order by snapshot.recorded_at desc limit 1
  );

  if active_rules.id is null then
    return jsonb_build_object(
      'status', 'UNKNOWN',
      'ruleVersion', null,
      'reasons', '[]'::jsonb,
      'missingData', case when missing_users > 0
        then jsonb_build_array('verified_competitive_rule_set', 'rank_snapshot')
        else jsonb_build_array('verified_competitive_rule_set')
      end
    );
  end if;
  return jsonb_build_object(
    'status', 'NEEDS_REVIEW',
    'ruleVersion', active_rules.rule_version,
    'reasons', '[]'::jsonb,
    'missingData', case when missing_users > 0
      then jsonb_build_array('rank_snapshot')
      else jsonb_build_array('supported_rule_evaluator')
    end
  );
end;
$$;

revoke all on function public.get_matching_compatibility(uuid[]) from public, anon;
grant execute on function public.get_matching_compatibility(uuid[]) to authenticated;

create policy "Match members can read skill snapshots for their match"
  on public.player_skill_snapshots for select to authenticated
  using (
    exists (
      select 1 from public.match_members teammate
      where teammate.user_id = player_skill_snapshots.user_id
        and public.is_match_member(teammate.match_id)
    )
  );

grant select on public.match_quality_snapshots to authenticated;

do $$
begin
  if exists (
    select 1 from pg_catalog.pg_publication
    where pubname = 'supabase_realtime'
  ) and not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'match_quality_snapshots'
  ) then
    alter publication supabase_realtime add table public.match_quality_snapshots;
  end if;
end;
$$;

