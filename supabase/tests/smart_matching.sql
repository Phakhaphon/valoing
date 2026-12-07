begin;

do $$
declare
  test_users uuid[] := array[
    '00000000-0000-0000-0000-000000000101'::uuid,
    '00000000-0000-0000-0000-000000000102'::uuid,
    '00000000-0000-0000-0000-000000000103'::uuid,
    '00000000-0000-0000-0000-000000000104'::uuid,
    '00000000-0000-0000-0000-000000000105'::uuid
  ];
  primary_roles text[] := array['duelist', 'duelist', 'controller', 'initiator', 'sentinel'];
  secondary_roles text[] := array['initiator', 'sentinel', 'sentinel', 'controller', 'controller'];
  i integer;
  resulting_match_id uuid;
  future_period_rejected boolean := false;
begin
  for i in 1..5 loop
    insert into auth.users (
      id, aud, role, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at
    ) values (
      test_users[i], 'authenticated', 'authenticated',
      'smart-matching-test-' || i || '@example.test', now(), '{}', now(), now()
    );
    perform set_config('request.jwt.claim.sub', test_users[i]::text, true);
    perform public.save_player_profile(
      'Player ' || i, 'AP', primary_roles[i], secondary_roles[i],
      'Gold ' || i, 50::smallint, null::text
    );
    insert into public.riot_accounts (user_id, puuid, game_name, tag_line, region, connected_at)
    values (test_users[i], 'smart-matching-puuid-' || i, 'Player', i::text, 'AP', now());
    perform public.join_solo_queue(gen_random_uuid(), 'test-cipher-' || i, 'PARTY_CODE', 30);
  end loop;

  begin
    insert into public.player_skill_snapshots (
      user_id, acs, match_count, period_start, period_end, data_source
    ) values (
      test_users[1], 200, 20, now() - interval '30 days', now() + interval '1 day', 'USER_PROVIDED'
    );
  exception when others then
    if sqlerrm = 'SKILL_PERIOD_END_FUTURE' then
      future_period_rejected := true;
    else
      raise;
    end if;
  end;
  if not future_period_rejected then
    raise exception 'future skill statistics must not be accepted';
  end if;

  select match.id into resulting_match_id
  from public.matches match
  join public.match_members member on member.match_id = match.id
  where member.user_id = any(test_users)
  group by match.id
  having count(distinct member.user_id) = 5;

  if resulting_match_id is null then
    raise exception 'expected five solo queue units to produce one exact-five match';
  end if;
  if not exists (
    select 1 from public.match_quality_snapshots quality
    where quality.match_id = resulting_match_id
      and quality.compatibility_status = 'UNKNOWN'
      and quality.role_relaxation_stage = 'STRICT'
      and quality.role_score = 100
  ) then
    raise exception 'expected strict role fit and conservative Competitive compatibility snapshot';
  end if;
end $$;

rollback;
