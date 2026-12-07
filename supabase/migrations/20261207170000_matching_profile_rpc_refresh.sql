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

notify pgrst, 'reload schema';
