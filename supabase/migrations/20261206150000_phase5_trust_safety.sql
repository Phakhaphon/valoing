alter table public.matches
  drop constraint matches_status_check,
  add constraint matches_status_check
    check (status in ('FOUND', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'DISPUTED')),
  add column disputed_at timestamptz;

create table public.trust_safety_policy_versions (
  id uuid primary key default gen_random_uuid(),
  version integer not null unique check (version > 0),
  policy_json jsonb not null check (jsonb_typeof(policy_json) = 'object'),
  is_active boolean not null default false,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index trust_safety_policy_one_active_idx
  on public.trust_safety_policy_versions (is_active) where is_active;

insert into public.trust_safety_policy_versions (version, policy_json, is_active)
values (
  1,
  '{
    "feedbackDeadlineDays": 7,
    "reportWindowDays": 30,
    "appealWindowDays": 30,
    "disputeWindowHours": 72,
    "maxFeedbackPerDay": 20,
    "maxReportsPerDay": 3,
    "minPublicReputationMatches": 5
  }'::jsonb,
  true
);

create table public.user_trust_roles (
  user_id uuid not null references public.users (id) on delete cascade,
  role text not null check (role in ('MODERATOR', 'ADMIN')),
  assigned_by uuid references public.users (id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.match_completions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete restrict,
  status text not null check (status in ('CONFIRMED', 'DISPUTED')),
  confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (match_id, user_id)
);

insert into public.match_completions (match_id, user_id, status, confirmed_at)
select match_id, user_id, 'CONFIRMED', voted_at
from public.match_completion_votes
on conflict (match_id, user_id) do nothing;

create index match_completions_user_match_idx
  on public.match_completions (user_id, match_id);

create table public.match_disputes (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 10 and 2000),
  status text not null default 'SUBMITTED'
    check (status in ('SUBMITTED', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (match_id, user_id)
);

create table public.player_feedback (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  reviewer_user_id uuid not null references public.users (id) on delete restrict,
  target_user_id uuid not null references public.users (id) on delete restrict,
  category text not null check (
    category in ('TEAMWORK', 'COMMUNICATION', 'SPORTSMANSHIP', 'RELIABILITY', 'POSITIVE_EXPERIENCE')
  ),
  rating smallint check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reviewer_user_id <> target_user_id),
  unique (match_id, reviewer_user_id, target_user_id)
);

create index player_feedback_target_created_idx
  on public.player_feedback (target_user_id, created_at desc);
create index player_feedback_reviewer_created_idx
  on public.player_feedback (reviewer_user_id, created_at desc);

create table public.player_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_user_id uuid not null references public.users (id) on delete cascade,
  blocked_user_id uuid not null references public.users (id) on delete cascade,
  reason_category text check (
    reason_category is null or reason_category in ('HARASSMENT', 'UNWANTED_CONTACT', 'OTHER')
  ),
  created_at timestamptz not null default now(),
  check (blocker_user_id <> blocked_user_id),
  unique (blocker_user_id, blocked_user_id)
);

create index player_blocks_reverse_idx on public.player_blocks (blocked_user_id, blocker_user_id);

create table public.player_reports (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete restrict,
  reporter_user_id uuid not null references public.users (id) on delete restrict,
  reported_user_id uuid not null references public.users (id) on delete restrict,
  category text not null check (
    category in (
      'HARASSMENT', 'HATEFUL_CONDUCT', 'CHEATING_SUSPICION', 'SABOTAGE',
      'AFK_OR_ABANDONMENT', 'INAPPROPRIATE_NAME', 'OTHER'
    )
  ),
  description text check (description is null or char_length(description) <= 2000),
  status text not null default 'SUBMITTED' check (
    status in ('SUBMITTED', 'UNDER_REVIEW', 'NEEDS_INFORMATION', 'ACTION_TAKEN', 'NO_ACTION', 'CLOSED')
  ),
  priority text not null default 'NORMAL' check (priority in ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
  assigned_moderator_id uuid references public.users (id) on delete set null,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  check (reporter_user_id <> reported_user_id),
  unique (match_id, reporter_user_id, reported_user_id, category)
);

create index player_reports_queue_idx
  on public.player_reports (status, priority, submitted_at);
create index player_reports_reporter_idx
  on public.player_reports (reporter_user_id, submitted_at desc);

create table public.moderation_cases (
  id uuid primary key default gen_random_uuid(),
  report_id uuid unique references public.player_reports (id) on delete restrict,
  target_user_id uuid not null references public.users (id) on delete restrict,
  status text not null default 'OPEN'
    check (status in ('OPEN', 'UNDER_REVIEW', 'NEEDS_INFORMATION', 'DECIDED', 'CLOSED')),
  assigned_moderator_id uuid references public.users (id) on delete set null,
  decision_code text,
  decision_reason text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    decision_code is null or decision_code in (
      'NO_ACTION', 'WARNING', 'TEMPORARY_RESTRICTION', 'QUEUE_RESTRICTION',
      'TEMPORARY_SUSPENSION', 'PERMANENT_SUSPENSION'
    )
  )
);

create table public.user_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete restrict,
  case_id uuid not null references public.moderation_cases (id) on delete restrict,
  sanction_type text not null check (
    sanction_type in (
      'WARNING', 'TEMPORARY_RESTRICTION', 'QUEUE_RESTRICTION',
      'TEMPORARY_SUSPENSION', 'PERMANENT_SUSPENSION'
    )
  ),
  reason_code text not null,
  starts_at timestamptz not null,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null references public.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  check (expires_at is null or expires_at > starts_at),
  check (
    (sanction_type = 'PERMANENT_SUSPENSION' and expires_at is null)
    or (sanction_type <> 'PERMANENT_SUSPENSION' and expires_at is not null)
  )
);

create index user_sanctions_active_idx
  on public.user_sanctions (user_id, starts_at, expires_at)
  where revoked_at is null;

create table public.moderation_appeals (
  id uuid primary key default gen_random_uuid(),
  sanction_id uuid not null unique references public.user_sanctions (id) on delete restrict,
  user_id uuid not null references public.users (id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 10 and 2000),
  status text not null default 'SUBMITTED'
    check (status in ('SUBMITTED', 'UNDER_REVIEW', 'UPHELD', 'REVERSED', 'MODIFIED')),
  reviewer_id uuid references public.users (id) on delete set null,
  decision_reason text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create index moderation_appeals_queue_idx
  on public.moderation_appeals (status, created_at);

create table public.moderation_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.users (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id uuid,
  reason text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index moderation_audit_logs_created_idx
  on public.moderation_audit_logs (created_at desc);

create table public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  type text not null,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 500),
  reference_type text,
  reference_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index user_notifications_unread_idx
  on public.user_notifications (user_id, created_at desc) where read_at is null;

create table public.player_reputation_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  reputation_score numeric(5, 2),
  completed_matches integer not null check (completed_matches >= 0),
  participation_rate numeric(5, 4) check (participation_rate between 0 and 1),
  positive_feedback_rate numeric(5, 4) check (positive_feedback_rate between 0 and 1),
  confirmed_conduct_actions integer not null check (confirmed_conduct_actions >= 0),
  confidence_score numeric(5, 4) not null check (confidence_score between 0 and 1),
  model_version text not null,
  calculated_at timestamptz not null default now()
);

create index player_reputation_snapshots_user_calculated_idx
  on public.player_reputation_snapshots (user_id, calculated_at desc);

create function public.has_trust_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_trust_roles role_entry
    where role_entry.user_id = (select auth.uid())
      and (
        role_entry.role = p_role
        or (p_role = 'MODERATOR' and role_entry.role = 'ADMIN')
      )
  );
$$;

create function public.is_trust_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_trust_role('MODERATOR');
$$;

create function public.is_trust_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_trust_role('ADMIN');
$$;

revoke all on function public.has_trust_role(text) from public, anon;
revoke all on function public.is_trust_moderator() from public, anon;
revoke all on function public.is_trust_admin() from public, anon;
grant execute on function public.has_trust_role(text) to authenticated;
grant execute on function public.is_trust_moderator() to authenticated;
grant execute on function public.is_trust_admin() to authenticated;

create function public.guard_moderation_audit_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = 'AUDIT_LOG_APPEND_ONLY';
  return null;
end;
$$;

create trigger moderation_audit_logs_append_only
  before update or delete on public.moderation_audit_logs
  for each row execute function public.guard_moderation_audit_append_only();

revoke all on function public.guard_moderation_audit_append_only() from public, anon, authenticated;

create function public.trust_safety_policy_value(p_key text, p_default integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select (policy.policy_json ->> p_key)::integer
      from public.trust_safety_policy_versions policy
      where policy.is_active
      order by policy.version desc
      limit 1
    ),
    p_default
  );
$$;

create function public.create_trust_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_reference_type text,
  p_reference_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  notification_id uuid;
begin
  insert into public.user_notifications (
    user_id, type, title, body, reference_type, reference_id
  ) values (
    p_user_id, p_type, p_title, p_body, p_reference_type, p_reference_id
  )
  returning id into notification_id;
  return notification_id;
end;
$$;

create function public.append_moderation_audit(
  p_action text,
  p_target_type text,
  p_target_id uuid,
  p_reason text,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  audit_id uuid;
begin
  if auth.uid() is null or not public.is_trust_moderator() then
    raise exception using errcode = 'P0001', message = 'MODERATOR_REQUIRED';
  end if;
  insert into public.moderation_audit_logs (
    actor_user_id, action, target_type, target_id, reason, metadata
  ) values (
    auth.uid(), p_action, p_target_type, p_target_id, p_reason,
    coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into audit_id;
  return audit_id;
end;
$$;

create function public.block_player(p_blocked_user_id uuid, p_reason_category text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  block_id uuid;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_blocked_user_id is null or p_blocked_user_id = current_user_id then
    raise exception using errcode = 'P0001', message = 'INVALID_BLOCK_TARGET';
  end if;
  if not exists (select 1 from public.users where id = p_blocked_user_id) then
    raise exception using errcode = 'P0001', message = 'INVALID_BLOCK_TARGET';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(827341925);
  insert into public.player_blocks (blocker_user_id, blocked_user_id, reason_category)
  values (current_user_id, p_blocked_user_id, p_reason_category)
  on conflict (blocker_user_id, blocked_user_id) do nothing
  returning id into block_id;
  if block_id is null then
    select id into block_id from public.player_blocks
    where blocker_user_id = current_user_id and blocked_user_id = p_blocked_user_id;
    return jsonb_build_object('blocked', true, 'alreadyBlocked', true, 'blockId', block_id);
  end if;
  perform public.create_trust_notification(
    current_user_id, 'BLOCK_UPDATED', 'อัปเดตรายชื่อบล็อกแล้ว',
    'ผู้เล่นถูกเพิ่มในรายชื่อบล็อกของคุณ', 'BLOCK', block_id
  );
  return jsonb_build_object('blocked', true, 'alreadyBlocked', false, 'blockId', block_id);
end;
$$;

create function public.unblock_player(p_blocked_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  deleted_count integer;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_blocked_user_id is null or p_blocked_user_id = current_user_id then
    raise exception using errcode = 'P0001', message = 'INVALID_BLOCK_TARGET';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(827341925);
  delete from public.player_blocks
  where blocker_user_id = current_user_id and blocked_user_id = p_blocked_user_id;
  get diagnostics deleted_count = row_count;
  if deleted_count > 0 then
    perform public.create_trust_notification(
      current_user_id, 'BLOCK_UPDATED', 'อัปเดตรายชื่อบล็อกแล้ว',
      'ผู้เล่นถูกนำออกจากรายชื่อบล็อกของคุณ', 'BLOCK', p_blocked_user_id
    );
  end if;
  return jsonb_build_object('blocked', false, 'removed', deleted_count > 0);
end;
$$;

create function public.submit_match_feedback(
  p_match_id uuid,
  p_target_user_id uuid,
  p_category text,
  p_rating smallint default null,
  p_comment text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_match public.matches%rowtype;
  feedback_id uuid;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_target_user_id is null or p_target_user_id = current_user_id
    or p_category is null
    or p_category not in ('TEAMWORK', 'COMMUNICATION', 'SPORTSMANSHIP', 'RELIABILITY', 'POSITIVE_EXPERIENCE')
    or (p_rating is not null and p_rating not between 1 and 5)
    or (p_comment is not null and char_length(p_comment) > 1000) then
    raise exception using errcode = 'P0001', message = 'INVALID_FEEDBACK';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(current_user_id::text, 5)
  );
  select * into target_match from public.matches
  where id = p_match_id for update;
  if not found or target_match.status <> 'COMPLETED' or target_match.completed_at is null
    or target_match.completed_at < now() - make_interval(
      days => public.trust_safety_policy_value('feedbackDeadlineDays', 7)
    ) then
    raise exception using errcode = 'P0001', message = 'FEEDBACK_WINDOW_CLOSED';
  end if;
  if not exists (
    select 1 from public.match_members member
    where member.match_id = p_match_id and member.user_id = current_user_id
  ) or not exists (
    select 1 from public.match_members member
    where member.match_id = p_match_id and member.user_id = p_target_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'MATCH_ACCESS_DENIED';
  end if;
  if exists (
    select 1 from public.player_feedback feedback
    where feedback.match_id = p_match_id
      and feedback.reviewer_user_id = current_user_id
      and feedback.target_user_id = p_target_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'FEEDBACK_ALREADY_SUBMITTED';
  end if;
  if (
    select count(*) from public.player_feedback feedback
    where feedback.reviewer_user_id = current_user_id
      and feedback.created_at >= now() - interval '24 hours'
  ) >= public.trust_safety_policy_value('maxFeedbackPerDay', 20) then
    raise exception using errcode = 'P0001', message = 'FEEDBACK_RATE_LIMITED';
  end if;

  insert into public.player_feedback (
    match_id, reviewer_user_id, target_user_id, category, rating, comment
  ) values (
    p_match_id, current_user_id, p_target_user_id, p_category, p_rating,
    nullif(btrim(p_comment), '')
  )
  returning id into feedback_id;
  return jsonb_build_object('feedbackId', feedback_id);
end;
$$;

create function public.submit_player_report(
  p_match_id uuid,
  p_reported_user_id uuid,
  p_category text,
  p_description text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_match public.matches%rowtype;
  report_id uuid;
  case_id uuid;
  report_priority text;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_reported_user_id is null or p_reported_user_id = current_user_id
    or p_category is null
    or p_category not in (
      'HARASSMENT', 'HATEFUL_CONDUCT', 'CHEATING_SUSPICION', 'SABOTAGE',
      'AFK_OR_ABANDONMENT', 'INAPPROPRIATE_NAME', 'OTHER'
    )
    or (p_description is not null and char_length(p_description) > 2000) then
    raise exception using errcode = 'P0001', message = 'INVALID_REPORT';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(current_user_id::text, 6)
  );
  select * into target_match from public.matches where id = p_match_id;
  if not found
    or target_match.status not in ('FOUND', 'ACTIVE', 'COMPLETED', 'DISPUTED')
    or target_match.found_at < now() - make_interval(
      days => public.trust_safety_policy_value('reportWindowDays', 30)
    ) then
    raise exception using errcode = 'P0001', message = 'REPORT_WINDOW_CLOSED';
  end if;
  if not exists (
    select 1 from public.match_members member
    where member.match_id = p_match_id and member.user_id = current_user_id
  ) or not exists (
    select 1 from public.match_members member
    where member.match_id = p_match_id and member.user_id = p_reported_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'MATCH_ACCESS_DENIED';
  end if;
  if exists (
    select 1 from public.player_reports report
    where report.match_id = p_match_id
      and report.reporter_user_id = current_user_id
      and report.reported_user_id = p_reported_user_id
      and report.category = p_category
  ) then
    raise exception using errcode = 'P0001', message = 'REPORT_ALREADY_SUBMITTED';
  end if;
  if (
    select count(*) from public.player_reports report
    where report.reporter_user_id = current_user_id
      and report.submitted_at >= now() - interval '24 hours'
  ) >= public.trust_safety_policy_value('maxReportsPerDay', 3) then
    raise exception using errcode = 'P0001', message = 'REPORT_RATE_LIMITED';
  end if;

  report_priority := case p_category
    when 'HARASSMENT' then 'HIGH'
    when 'HATEFUL_CONDUCT' then 'HIGH'
    else 'NORMAL'
  end;
  insert into public.player_reports (
    match_id, reporter_user_id, reported_user_id, category, description, priority
  ) values (
    p_match_id, current_user_id, p_reported_user_id, p_category,
    nullif(btrim(p_description), ''), report_priority
  )
  returning id into report_id;
  insert into public.moderation_cases (report_id, target_user_id)
  values (report_id, p_reported_user_id)
  returning id into case_id;
  perform public.create_trust_notification(
    current_user_id, 'REPORT_RECEIVED', 'ได้รับรายงานแล้ว',
    'ทีมดูแลจะตรวจสอบรายงานตามขั้นตอน', 'REPORT', report_id
  );
  return jsonb_build_object('reportId', report_id, 'caseId', case_id, 'status', 'SUBMITTED');
end;
$$;

create or replace function public.vote_match_completed(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_match public.matches%rowtype;
  completion_count integer;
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

  insert into public.match_completions (match_id, user_id, status)
  values (p_match_id, current_user_id, 'CONFIRMED')
  on conflict (match_id, user_id) do nothing;
  insert into public.match_completion_votes (match_id, user_id)
  values (p_match_id, current_user_id)
  on conflict (match_id, user_id) do nothing;
  select count(*) into completion_count
  from public.match_completions
  where match_id = p_match_id and status = 'CONFIRMED';

  if completion_count = target_match.member_count then
    update public.matches
    set status = 'COMPLETED', completed_at = now(), updated_at = now()
    where id = p_match_id;
    update public.match_members set membership_status = 'INACTIVE' where match_id = p_match_id;
    update public.match_invite_secrets
    set status = 'CONSUMED', updated_at = now()
    where match_id = p_match_id and status = 'ACTIVE';
    insert into public.matching_events (match_id, event_type, actor_user_id)
    values (p_match_id, 'MATCH_COMPLETED', current_user_id);
    insert into public.user_notifications (user_id, type, title, body, reference_type, reference_id)
    select member.user_id, 'MATCH_COMPLETED', 'Match เสร็จสิ้น',
      'สมาชิกทุกคนยืนยันการจบ Match แล้ว', 'MATCH', p_match_id
    from public.match_members member
    where member.match_id = p_match_id;
  end if;

  return jsonb_build_object('votes', completion_count, 'required', target_match.member_count);
end;
$$;

create function public.dispute_my_match(p_match_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_match public.matches%rowtype;
  dispute_id uuid;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 10 or char_length(p_reason) > 2000 then
    raise exception using errcode = 'P0001', message = 'INVALID_DISPUTE';
  end if;
  select * into target_match from public.matches where id = p_match_id for update;
  if not found or target_match.status <> 'COMPLETED' or target_match.completed_at is null
    or target_match.completed_at < now() - make_interval(
      hours => public.trust_safety_policy_value('disputeWindowHours', 72)
    ) then
    raise exception using errcode = 'P0001', message = 'DISPUTE_WINDOW_CLOSED';
  end if;
  if not exists (
    select 1 from public.match_members where match_id = p_match_id and user_id = current_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'MATCH_ACCESS_DENIED';
  end if;
  if exists (
    select 1 from public.match_disputes
    where match_id = p_match_id and user_id = current_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'DISPUTE_ALREADY_SUBMITTED';
  end if;
  insert into public.match_disputes (match_id, user_id, reason)
  values (p_match_id, current_user_id, btrim(p_reason))
  returning id into dispute_id;
  update public.matches
  set status = 'DISPUTED', disputed_at = now(), updated_at = now()
  where id = p_match_id;
  update public.match_completions
  set status = 'DISPUTED'
  where match_id = p_match_id and user_id = current_user_id;
  insert into public.user_notifications (user_id, type, title, body, reference_type, reference_id)
  select member.user_id, 'MATCH_DISPUTED', 'มีข้อโต้แย้งเกี่ยวกับ Match',
    'สมาชิกได้แจ้งข้อโต้แย้ง ระบบจะตรวจสอบตามขั้นตอน', 'MATCH', p_match_id
  from public.match_members member
  where member.match_id = p_match_id and member.user_id <> current_user_id;
  return jsonb_build_object('disputeId', dispute_id, 'status', 'DISPUTED');
end;
$$;

create function public.claim_moderation_report(p_report_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_report public.player_reports%rowtype;
begin
  if current_user_id is null or not public.is_trust_moderator() then
    raise exception using errcode = 'P0001', message = 'MODERATOR_REQUIRED';
  end if;
  select * into target_report from public.player_reports where id = p_report_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'REPORT_NOT_FOUND';
  end if;
  if target_report.assigned_moderator_id is not null
    and target_report.assigned_moderator_id <> current_user_id
    and not public.is_trust_admin() then
    raise exception using errcode = 'P0001', message = 'REPORT_ASSIGNED_TO_OTHER';
  end if;
  if target_report.status not in ('SUBMITTED', 'UNDER_REVIEW', 'NEEDS_INFORMATION') then
    raise exception using errcode = 'P0001', message = 'REPORT_ALREADY_CLOSED';
  end if;
  update public.player_reports
  set status = 'UNDER_REVIEW', assigned_moderator_id = current_user_id, updated_at = now()
  where id = p_report_id;
  update public.moderation_cases
  set status = 'UNDER_REVIEW', assigned_moderator_id = current_user_id, updated_at = now()
  where report_id = p_report_id;
  perform public.append_moderation_audit(
    'REPORT_CLAIMED', 'REPORT', p_report_id, 'Assigned for review', '{}'::jsonb
  );
  return jsonb_build_object('reportId', p_report_id, 'status', 'UNDER_REVIEW');
end;
$$;

create function public.decide_moderation_report(
  p_report_id uuid,
  p_decision_code text,
  p_reason text,
  p_duration_hours integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_report public.player_reports%rowtype;
  target_case public.moderation_cases%rowtype;
  sanction_id uuid;
  restriction_hours integer;
begin
  if current_user_id is null or not public.is_trust_moderator() then
    raise exception using errcode = 'P0001', message = 'MODERATOR_REQUIRED';
  end if;
  if p_decision_code is null or p_decision_code not in (
    'NO_ACTION', 'WARNING', 'TEMPORARY_RESTRICTION', 'QUEUE_RESTRICTION',
    'TEMPORARY_SUSPENSION', 'PERMANENT_SUSPENSION'
  ) or p_reason is null or char_length(btrim(p_reason)) < 10
    or char_length(p_reason) > 2000 then
    raise exception using errcode = 'P0001', message = 'INVALID_MODERATION_DECISION';
  end if;
  select * into target_report from public.player_reports where id = p_report_id for update;
  if not found or target_report.status not in ('UNDER_REVIEW', 'SUBMITTED', 'NEEDS_INFORMATION') then
    raise exception using errcode = 'P0001', message = 'REPORT_ALREADY_CLOSED';
  end if;
  if target_report.assigned_moderator_id is not null
    and target_report.assigned_moderator_id <> current_user_id
    and not public.is_trust_admin() then
    raise exception using errcode = 'P0001', message = 'REPORT_ASSIGNED_TO_OTHER';
  end if;
  select * into target_case from public.moderation_cases
  where report_id = p_report_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'CASE_NOT_FOUND';
  end if;
  if p_decision_code = 'PERMANENT_SUSPENSION' and not public.is_trust_admin() then
    raise exception using errcode = 'P0001', message = 'ADMIN_REQUIRED';
  end if;
  if p_decision_code in (
    'TEMPORARY_RESTRICTION', 'QUEUE_RESTRICTION', 'TEMPORARY_SUSPENSION'
  ) and (p_duration_hours is null or p_duration_hours < 1 or p_duration_hours > 720) then
    raise exception using errcode = 'P0001', message = 'INVALID_SANCTION_DURATION';
  end if;
  if p_decision_code = 'PERMANENT_SUSPENSION' and p_duration_hours is not null then
    raise exception using errcode = 'P0001', message = 'INVALID_SANCTION_DURATION';
  end if;

  update public.player_reports
  set status = case when p_decision_code = 'NO_ACTION' then 'NO_ACTION' else 'ACTION_TAKEN' end,
      assigned_moderator_id = current_user_id,
      updated_at = now(), closed_at = now()
  where id = p_report_id;
  update public.moderation_cases
  set status = 'DECIDED', assigned_moderator_id = current_user_id,
      decision_code = p_decision_code, decision_reason = btrim(p_reason),
      decided_at = now(), updated_at = now()
  where id = target_case.id;

  if p_decision_code <> 'NO_ACTION' then
    perform pg_catalog.pg_advisory_xact_lock(827341925);
    restriction_hours := case
      when p_decision_code = 'WARNING' then 4320
      when p_decision_code = 'PERMANENT_SUSPENSION' then null
      else p_duration_hours
    end;
    insert into public.user_sanctions (
      user_id, case_id, sanction_type, reason_code, starts_at, expires_at, created_by
    ) values (
      target_report.reported_user_id, target_case.id, p_decision_code,
      target_report.category, now(),
      case when restriction_hours is null then null
        else now() + make_interval(hours => restriction_hours) end,
      current_user_id
    )
    returning id into sanction_id;
    perform public.create_trust_notification(
      target_report.reported_user_id, 'MODERATION_ACTION',
      'มีการดำเนินการด้านความปลอดภัยของบัญชี',
      'ตรวจสอบรายละเอียดและช่องทางอุทธรณ์ได้จากหน้าความปลอดภัยของบัญชี',
      'SANCTION', sanction_id
    );
  end if;
  perform public.create_trust_notification(
    target_report.reporter_user_id, 'REPORT_STATUS',
    'ตรวจสอบรายงานแล้ว', 'ทีมดูแลตรวจสอบรายงานของคุณเรียบร้อยแล้ว',
    'REPORT', p_report_id
  );
  perform public.append_moderation_audit(
    'REPORT_DECIDED', 'REPORT', p_report_id, btrim(p_reason),
    jsonb_build_object('decisionCode', p_decision_code, 'sanctionId', sanction_id)
  );
  return jsonb_build_object(
    'reportId', p_report_id,
    'status', case when p_decision_code = 'NO_ACTION' then 'NO_ACTION' else 'ACTION_TAKEN' end,
    'sanctionId', sanction_id
  );
end;
$$;

create function public.submit_moderation_appeal(p_sanction_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_sanction public.user_sanctions%rowtype;
  appeal_id uuid;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 10 or char_length(p_reason) > 2000 then
    raise exception using errcode = 'P0001', message = 'INVALID_APPEAL';
  end if;
  select * into target_sanction from public.user_sanctions
  where id = p_sanction_id and user_id = current_user_id for update;
  if not found or target_sanction.revoked_at is not null
    or target_sanction.created_at < now() - make_interval(
      days => public.trust_safety_policy_value('appealWindowDays', 30)
    ) then
    raise exception using errcode = 'P0001', message = 'APPEAL_WINDOW_CLOSED';
  end if;
  if exists (
    select 1 from public.moderation_appeals appeal
    where appeal.sanction_id = p_sanction_id
  ) then
    raise exception using errcode = 'P0001', message = 'APPEAL_ALREADY_SUBMITTED';
  end if;
  insert into public.moderation_appeals (sanction_id, user_id, reason)
  values (p_sanction_id, current_user_id, btrim(p_reason))
  returning id into appeal_id;
  perform public.create_trust_notification(
    current_user_id, 'APPEAL_RECEIVED', 'ได้รับคำอุทธรณ์แล้ว',
    'ทีมดูแลจะตรวจสอบคำอุทธรณ์ของคุณ', 'APPEAL', appeal_id
  );
  return jsonb_build_object('appealId', appeal_id, 'status', 'SUBMITTED');
end;
$$;

create function public.decide_moderation_appeal(
  p_appeal_id uuid,
  p_decision text,
  p_reason text,
  p_new_expires_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_appeal public.moderation_appeals%rowtype;
  target_sanction public.user_sanctions%rowtype;
begin
  if current_user_id is null or not public.is_trust_moderator() then
    raise exception using errcode = 'P0001', message = 'MODERATOR_REQUIRED';
  end if;
  if p_decision is null or p_decision not in ('UPHELD', 'REVERSED', 'MODIFIED')
    or p_reason is null or char_length(btrim(p_reason)) < 10 or char_length(p_reason) > 2000 then
    raise exception using errcode = 'P0001', message = 'INVALID_APPEAL_DECISION';
  end if;
  select * into target_appeal from public.moderation_appeals
  where id = p_appeal_id for update;
  if not found or target_appeal.status not in ('SUBMITTED', 'UNDER_REVIEW') then
    raise exception using errcode = 'P0001', message = 'APPEAL_ALREADY_DECIDED';
  end if;
  select * into target_sanction from public.user_sanctions
  where id = target_appeal.sanction_id for update;
  if target_sanction.created_by = current_user_id then
    raise exception using errcode = 'P0001', message = 'APPEAL_REVIEWER_MUST_DIFFER';
  end if;
  if p_decision = 'MODIFIED' and (
    p_new_expires_at is null or p_new_expires_at <= now()
    or target_sanction.expires_at is null
    or (target_sanction.expires_at is not null and p_new_expires_at > target_sanction.expires_at)
  ) then
    raise exception using errcode = 'P0001', message = 'INVALID_APPEAL_EXPIRATION';
  end if;
  if p_decision <> 'MODIFIED' and p_new_expires_at is not null then
    raise exception using errcode = 'P0001', message = 'INVALID_APPEAL_EXPIRATION';
  end if;

  update public.moderation_appeals
  set status = p_decision, reviewer_id = current_user_id,
      decision_reason = btrim(p_reason), decided_at = now()
  where id = p_appeal_id;
  perform pg_catalog.pg_advisory_xact_lock(827341925);
  if p_decision = 'REVERSED' then
    update public.user_sanctions set revoked_at = now() where id = target_sanction.id;
  elsif p_decision = 'MODIFIED' then
    update public.user_sanctions set expires_at = p_new_expires_at where id = target_sanction.id;
  end if;
  perform public.create_trust_notification(
    target_appeal.user_id, 'APPEAL_STATUS', 'ผลคำอุทธรณ์',
    'ตรวจสอบผลและเหตุผลได้จากหน้าความปลอดภัยของบัญชี',
    'APPEAL', p_appeal_id
  );
  perform public.append_moderation_audit(
    'APPEAL_DECIDED', 'APPEAL', p_appeal_id, btrim(p_reason),
    jsonb_build_object('decision', p_decision, 'sanctionId', target_sanction.id)
  );
  return jsonb_build_object('appealId', p_appeal_id, 'status', p_decision);
end;
$$;

create function public.set_trust_user_role(
  p_user_id uuid,
  p_role text,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null or not public.is_trust_admin() then
    raise exception using errcode = 'P0001', message = 'ADMIN_REQUIRED';
  end if;
  if p_user_id is null or p_role is null or p_role not in ('MODERATOR', 'ADMIN')
    or not exists (select 1 from public.users where id = p_user_id) then
    raise exception using errcode = 'P0001', message = 'INVALID_ROLE_ASSIGNMENT';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(827341926);
  if p_enabled then
    insert into public.user_trust_roles (user_id, role, assigned_by)
    values (p_user_id, p_role, current_user_id)
    on conflict (user_id, role) do update
      set assigned_by = excluded.assigned_by, assigned_at = now();
  else
    if p_role = 'ADMIN'
      and exists (
        select 1 from public.user_trust_roles
        where user_id = p_user_id and role = 'ADMIN'
      )
      and (select count(*) from public.user_trust_roles where role = 'ADMIN') <= 1 then
      raise exception using errcode = 'P0001', message = 'LAST_ADMIN_REQUIRED';
    end if;
    delete from public.user_trust_roles where user_id = p_user_id and role = p_role;
  end if;
  perform public.append_moderation_audit(
    case when p_enabled then 'TRUST_ROLE_GRANTED' else 'TRUST_ROLE_REVOKED' end,
    'USER', p_user_id, 'Role assignment updated',
    jsonb_build_object('role', p_role, 'enabled', p_enabled)
  );
  return jsonb_build_object('userId', p_user_id, 'role', p_role, 'enabled', p_enabled);
end;
$$;

create function public.mark_notification_read(p_notification_id uuid)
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
  update public.user_notifications
  set read_at = coalesce(read_at, now())
  where id = p_notification_id and user_id = current_user_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOTIFICATION_NOT_FOUND';
  end if;
  return jsonb_build_object('notificationId', p_notification_id, 'read', true);
end;
$$;

create function public.get_my_reputation()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  completed_count integer;
  participated_count integer;
  feedback_count integer;
  positive_count integer;
  conduct_count integer;
  participation_value numeric;
  positive_value numeric;
  confidence_value numeric;
  snapshot_id uuid;
  recent_snapshot public.player_reputation_snapshots%rowtype;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(current_user_id::text, 7)
  );
  select * into recent_snapshot
  from public.player_reputation_snapshots snapshot
  where snapshot.user_id = current_user_id
    and snapshot.calculated_at >= now() - interval '1 hour'
  order by snapshot.calculated_at desc
  limit 1;
  if found then
    return jsonb_build_object(
      'snapshotId', recent_snapshot.id,
      'reputationScore', recent_snapshot.reputation_score,
      'completedMatches', recent_snapshot.completed_matches,
      'participationRate', recent_snapshot.participation_rate,
      'positiveFeedbackRate', recent_snapshot.positive_feedback_rate,
      'confirmedConductActions', recent_snapshot.confirmed_conduct_actions,
      'confidence', recent_snapshot.confidence_score,
      'modelVersion', recent_snapshot.model_version
    );
  end if;

  select count(*) into completed_count
  from public.match_members member
  join public.matches target_match on target_match.id = member.match_id
  where member.user_id = current_user_id
    and target_match.status in ('COMPLETED', 'DISPUTED');
  select count(*) into participated_count
  from public.match_completions completion
  join public.matches target_match on target_match.id = completion.match_id
  where completion.user_id = current_user_id
    and completion.status = 'CONFIRMED'
    and target_match.status in ('COMPLETED', 'DISPUTED');
  select count(*), count(*) filter (
    where feedback.category = 'POSITIVE_EXPERIENCE' or feedback.rating >= 4
  )
  into feedback_count, positive_count
  from public.player_feedback feedback
  where feedback.target_user_id = current_user_id;
  select count(*) into conduct_count
  from public.user_sanctions sanction
  where sanction.user_id = current_user_id
    and sanction.sanction_type <> 'WARNING'
    and sanction.revoked_at is null;

  participation_value := case when completed_count = 0 then null
    else participated_count::numeric / completed_count end;
  positive_value := case when feedback_count = 0 then null
    else positive_count::numeric / feedback_count end;
  confidence_value := least(1, completed_count::numeric / 10) * 0.5
    + least(1, feedback_count::numeric / 10) * 0.5;

  insert into public.player_reputation_snapshots (
    user_id, reputation_score, completed_matches, participation_rate,
    positive_feedback_rate, confirmed_conduct_actions, confidence_score, model_version
  ) values (
    current_user_id, null, completed_count, participation_value,
    positive_value, conduct_count, confidence_value, 'reputation-v1'
  )
  returning id into snapshot_id;
  return jsonb_build_object(
    'snapshotId', snapshot_id,
    'reputationScore', null,
    'completedMatches', completed_count,
    'participationRate', participation_value,
    'positiveFeedbackRate', positive_value,
    'feedbackCount', feedback_count,
    'confirmedConductActions', conduct_count,
    'confidence', confidence_value,
    'modelVersion', 'reputation-v1'
  );
end;
$$;

create function public.get_my_block_list()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  result jsonb;
begin
  if current_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'userId', block_entry.blocked_user_id,
    'displayName', coalesce(profile.display_name, 'ผู้เล่น'),
    'createdAt', block_entry.created_at
  ) order by block_entry.created_at desc), '[]'::jsonb)
  into result
  from public.player_blocks block_entry
  left join public.player_profiles profile on profile.user_id = block_entry.blocked_user_id
  where block_entry.blocker_user_id = current_user_id;
  return result;
end;
$$;

create function public.get_my_trust_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  return jsonb_build_object(
    'isModerator', public.is_trust_moderator(),
    'isAdmin', public.is_trust_admin()
  );
end;
$$;

create function public.get_moderation_report_queue(
  p_status text default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or not public.is_trust_moderator() then
    raise exception using errcode = 'P0001', message = 'MODERATOR_REQUIRED';
  end if;
  if p_status is not null and p_status not in (
    'SUBMITTED', 'UNDER_REVIEW', 'NEEDS_INFORMATION', 'ACTION_TAKEN', 'NO_ACTION', 'CLOSED'
  ) then
    raise exception using errcode = 'P0001', message = 'INVALID_REPORT_STATUS';
  end if;

  select coalesce(jsonb_agg(report_row.data order by report_row.priority_rank, report_row.submitted_at), '[]'::jsonb)
  into result
  from (
    select jsonb_build_object(
      'id', report.id,
      'matchId', report.match_id,
      'reporterUserId', report.reporter_user_id,
      'reporterName', reporter.display_name,
      'reportedUserId', report.reported_user_id,
      'reportedName', reported.display_name,
      'category', report.category,
      'description', report.description,
      'status', report.status,
      'priority', report.priority,
      'assignedModeratorId', report.assigned_moderator_id,
      'submittedAt', report.submitted_at,
      'caseId', moderation_case.id,
      'matchCode', target_match.match_code,
      'matchStatus', target_match.status
    ) as data,
    report.submitted_at,
    case report.priority when 'URGENT' then 0 when 'HIGH' then 1 when 'NORMAL' then 2 else 3 end as priority_rank
    from public.player_reports report
    join public.matches target_match on target_match.id = report.match_id
    left join public.player_profiles reporter on reporter.user_id = report.reporter_user_id
    left join public.player_profiles reported on reported.user_id = report.reported_user_id
    left join public.moderation_cases moderation_case on moderation_case.report_id = report.id
    where p_status is null or report.status = p_status
    order by priority_rank, report.submitted_at asc
    limit greatest(1, least(coalesce(p_limit, 50), 100))
  ) report_row;
  return result;
end;
$$;

create function public.get_moderation_metrics()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or not public.is_trust_moderator() then
    raise exception using errcode = 'P0001', message = 'MODERATOR_REQUIRED';
  end if;
  select jsonb_build_object(
    'submittedReports', count(*) filter (where report.status = 'SUBMITTED'),
    'underReview', count(*) filter (where report.status = 'UNDER_REVIEW'),
    'needsInformation', count(*) filter (where report.status = 'NEEDS_INFORMATION'),
    'actionTaken', count(*) filter (where report.status = 'ACTION_TAKEN'),
    'noAction', count(*) filter (where report.status = 'NO_ACTION')
  ) into result
  from public.player_reports report;
  return result;
end;
$$;

create function public.get_moderation_audit_logs(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or not public.is_trust_admin() then
    raise exception using errcode = 'P0001', message = 'ADMIN_REQUIRED';
  end if;
  select coalesce(jsonb_agg(to_jsonb(log_row) order by log_row.created_at desc), '[]'::jsonb)
  into result
  from (
    select id, actor_user_id, action, target_type, target_id, reason, metadata, created_at
    from public.moderation_audit_logs
    order by created_at desc
    limit greatest(1, least(coalesce(p_limit, 50), 100))
  ) log_row;
  return result;
end;
$$;

create function public.get_moderation_appeals(p_status text default 'SUBMITTED')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or not public.is_trust_moderator() then
    raise exception using errcode = 'P0001', message = 'MODERATOR_REQUIRED';
  end if;
  if p_status is not null and p_status not in (
    'SUBMITTED', 'UNDER_REVIEW', 'UPHELD', 'REVERSED', 'MODIFIED'
  ) then
    raise exception using errcode = 'P0001', message = 'INVALID_APPEAL_STATUS';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', appeal.id,
    'sanctionId', appeal.sanction_id,
    'userId', appeal.user_id,
    'userName', profile.display_name,
    'reason', appeal.reason,
    'status', appeal.status,
    'createdAt', appeal.created_at,
    'sanctionType', sanction.sanction_type,
    'sanctionCreatedBy', sanction.created_by,
    'sanctionExpiresAt', sanction.expires_at
  ) order by appeal.created_at asc), '[]'::jsonb)
  into result
  from public.moderation_appeals appeal
  join public.user_sanctions sanction on sanction.id = appeal.sanction_id
  left join public.player_profiles profile on profile.user_id = appeal.user_id
  where p_status is null or appeal.status = p_status;
  return result;
end;
$$;

alter function public.score_matching_candidate(uuid[]) rename to score_matching_candidate_base;

create function public.score_matching_candidate(p_queue_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_ids uuid[];
  base_quality jsonb;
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
  return base_quality;
end;
$$;

create function public.guard_queue_member_trust_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.user_sanctions sanction
    where sanction.user_id = new.user_id
      and sanction.sanction_type <> 'WARNING'
      and sanction.revoked_at is null
      and sanction.starts_at <= now()
      and (sanction.expires_at is null or sanction.expires_at > now())
  ) then
    raise exception using errcode = 'P0001', message = 'ACTIVE_SANCTION';
  end if;
  return new;
end;
$$;

create trigger matching_queue_member_trust_guard
  before insert on public.matching_queue_members
  for each row execute function public.guard_queue_member_trust_status();

revoke all on function public.guard_queue_member_trust_status() from public, anon, authenticated;

alter table public.trust_safety_policy_versions enable row level security;
alter table public.user_trust_roles enable row level security;
alter table public.match_completions enable row level security;
alter table public.match_disputes enable row level security;
alter table public.player_feedback enable row level security;
alter table public.player_blocks enable row level security;
alter table public.player_reports enable row level security;
alter table public.moderation_cases enable row level security;
alter table public.user_sanctions enable row level security;
alter table public.moderation_appeals enable row level security;
alter table public.moderation_audit_logs enable row level security;
alter table public.user_notifications enable row level security;
alter table public.player_reputation_snapshots enable row level security;

revoke all on table
  public.trust_safety_policy_versions,
  public.user_trust_roles,
  public.match_completions,
  public.match_disputes,
  public.player_feedback,
  public.player_blocks,
  public.player_reports,
  public.moderation_cases,
  public.user_sanctions,
  public.moderation_appeals,
  public.moderation_audit_logs,
  public.user_notifications,
  public.player_reputation_snapshots
from public, anon, authenticated;

create policy "Users can read active Trust and Safety policy"
  on public.trust_safety_policy_versions for select to authenticated
  using (is_active);
create policy "Users can read their own trust roles"
  on public.user_trust_roles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users can read their match completion records"
  on public.match_completions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users can read their own match disputes"
  on public.match_disputes for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Feedback authors and moderators can read feedback"
  on public.player_feedback for select to authenticated
  using (reviewer_user_id = (select auth.uid()) or public.is_trust_moderator());
create policy "Users can read their own block list"
  on public.player_blocks for select to authenticated
  using (blocker_user_id = (select auth.uid()));
create policy "Reporters and moderators can read reports"
  on public.player_reports for select to authenticated
  using (reporter_user_id = (select auth.uid()) or public.is_trust_moderator());
create policy "Moderators can read moderation cases"
  on public.moderation_cases for select to authenticated
  using (public.is_trust_moderator());
create policy "Sanctioned users and moderators can read sanctions"
  on public.user_sanctions for select to authenticated
  using (user_id = (select auth.uid()) or public.is_trust_moderator());
create policy "Appeal authors and moderators can read appeals"
  on public.moderation_appeals for select to authenticated
  using (user_id = (select auth.uid()) or public.is_trust_moderator());
create policy "Admins can read moderation audit logs"
  on public.moderation_audit_logs for select to authenticated
  using (public.is_trust_admin());
create policy "Users can read their own notifications"
  on public.user_notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users can read their own reputation snapshots"
  on public.player_reputation_snapshots for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.trust_safety_policy_versions, public.user_trust_roles,
  public.match_completions, public.match_disputes, public.player_feedback,
  public.player_blocks, public.player_reports, public.moderation_cases,
  public.user_sanctions, public.moderation_appeals, public.moderation_audit_logs,
  public.user_notifications, public.player_reputation_snapshots to authenticated;

revoke all on function public.trust_safety_policy_value(text, integer) from public, anon, authenticated;
revoke all on function public.create_trust_notification(uuid, text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.append_moderation_audit(text, text, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.block_player(uuid, text) from public, anon;
revoke all on function public.unblock_player(uuid) from public, anon;
revoke all on function public.submit_match_feedback(uuid, uuid, text, smallint, text) from public, anon;
revoke all on function public.submit_player_report(uuid, uuid, text, text) from public, anon;
revoke all on function public.dispute_my_match(uuid, text) from public, anon;
revoke all on function public.claim_moderation_report(uuid) from public, anon;
revoke all on function public.decide_moderation_report(uuid, text, text, integer) from public, anon;
revoke all on function public.submit_moderation_appeal(uuid, text) from public, anon;
revoke all on function public.decide_moderation_appeal(uuid, text, text, timestamptz) from public, anon;
revoke all on function public.set_trust_user_role(uuid, text, boolean) from public, anon;
revoke all on function public.mark_notification_read(uuid) from public, anon;
revoke all on function public.get_my_reputation() from public, anon;
revoke all on function public.get_my_block_list() from public, anon;
revoke all on function public.get_my_trust_access() from public, anon;
revoke all on function public.get_moderation_report_queue(text, integer) from public, anon;
revoke all on function public.get_moderation_metrics() from public, anon;
revoke all on function public.get_moderation_audit_logs(integer) from public, anon;
revoke all on function public.get_moderation_appeals(text) from public, anon;
revoke all on function public.score_matching_candidate_base(uuid[]) from public, anon, authenticated;
revoke all on function public.score_matching_candidate(uuid[]) from public, anon, authenticated;

grant execute on function public.block_player(uuid, text) to authenticated;
grant execute on function public.unblock_player(uuid) to authenticated;
grant execute on function public.submit_match_feedback(uuid, uuid, text, smallint, text) to authenticated;
grant execute on function public.submit_player_report(uuid, uuid, text, text) to authenticated;
grant execute on function public.vote_match_completed(uuid) to authenticated;
grant execute on function public.dispute_my_match(uuid, text) to authenticated;
grant execute on function public.claim_moderation_report(uuid) to authenticated;
grant execute on function public.decide_moderation_report(uuid, text, text, integer) to authenticated;
grant execute on function public.submit_moderation_appeal(uuid, text) to authenticated;
grant execute on function public.decide_moderation_appeal(uuid, text, text, timestamptz) to authenticated;
grant execute on function public.set_trust_user_role(uuid, text, boolean) to authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.get_my_reputation() to authenticated;
grant execute on function public.get_my_block_list() to authenticated;
grant execute on function public.get_my_trust_access() to authenticated;
grant execute on function public.get_moderation_report_queue(text, integer) to authenticated;
grant execute on function public.get_moderation_metrics() to authenticated;
grant execute on function public.get_moderation_audit_logs(integer) to authenticated;
grant execute on function public.get_moderation_appeals(text) to authenticated;





