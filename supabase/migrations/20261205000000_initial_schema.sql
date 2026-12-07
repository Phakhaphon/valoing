create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.roles (
  id text primary key,
  name text not null unique,
  team_default integer not null check (team_default >= 0)
);

insert into public.roles (id, name, team_default) values
  ('duelist', 'Duelist', 2),
  ('controller', 'Controller', 1),
  ('initiator', 'Initiator', 1),
  ('sentinel', 'Sentinel', 1);

create table public.player_profiles (
  user_id uuid primary key references public.users (id) on delete cascade,
  display_name text not null default 'Player' check (char_length(display_name) between 2 and 40),
  region text not null default 'AP' check (region in ('AMER', 'EU', 'AP', 'KR')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.riot_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users (id) on delete cascade,
  puuid text unique,
  game_name text,
  tag_line text,
  region text check (region in ('AMER', 'EU', 'AP', 'KR')),
  connected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.player_role_preferences (
  user_id uuid not null references public.users (id) on delete cascade,
  role_id text not null references public.roles (id),
  preference_order smallint not null check (preference_order between 1 and 3),
  primary key (user_id, role_id),
  unique (user_id, preference_order)
);

create table public.player_rank_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  rank_tier text not null,
  rr smallint not null check (rr between 0 and 100),
  source text not null default 'user_confirmed' check (source = 'user_confirmed'),
  recorded_at timestamptz not null default now()
);

create index player_rank_snapshots_user_recorded_idx
  on public.player_rank_snapshots (user_id, recorded_at desc);

create table public.player_statistics (
  user_id uuid primary key references public.users (id) on delete cascade,
  matches_played integer not null default 0 check (matches_played >= 0),
  kills integer not null default 0 check (kills >= 0),
  deaths integer not null default 0 check (deaths >= 0),
  assists integer not null default 0 check (assists >= 0),
  kd_ratio numeric(6, 3) check (kd_ratio >= 0),
  win_rate numeric(5, 2) check (win_rate between 0 and 100),
  headshot_percentage numeric(5, 2) check (headshot_percentage between 0 and 100),
  average_acs integer check (average_acs >= 0),
  source text not null,
  updated_at timestamptz not null default now()
);

create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_name text;
begin
  profile_name := left(
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Player'
    ),
    40
  );

  insert into public.users (id, email) values (new.id, new.email);
  insert into public.player_profiles (user_id, display_name) values (
    new.id,
    case when char_length(profile_name) < 2 then 'Player' else profile_name end
  );

  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create function public.save_player_profile(
  p_display_name text,
  p_region text,
  p_main_role text,
  p_secondary_role text,
  p_rank_tier text default null,
  p_rank_rr smallint default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_main_role = p_secondary_role
    or p_main_role not in ('duelist', 'controller', 'initiator', 'sentinel')
    or p_secondary_role not in ('duelist', 'controller', 'initiator', 'sentinel') then
    raise exception 'Invalid role preferences';
  end if;

  if (p_rank_tier is null) <> (p_rank_rr is null)
    or (p_rank_rr is not null and p_rank_rr not between 0 and 100) then
    raise exception 'Rank tier and RR must be provided together';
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

  if p_rank_tier is not null then
    insert into public.player_rank_snapshots (user_id, rank_tier, rr)
    values (current_user_id, p_rank_tier, p_rank_rr);
  end if;
end;
$$;

revoke all on function public.save_player_profile(text, text, text, text, text, smallint) from public, anon;
grant execute on function public.save_player_profile(text, text, text, text, text, smallint) to authenticated;

alter table public.users enable row level security;
alter table public.roles enable row level security;
alter table public.player_profiles enable row level security;
alter table public.riot_accounts enable row level security;
alter table public.player_role_preferences enable row level security;
alter table public.player_rank_snapshots enable row level security;
alter table public.player_statistics enable row level security;

create policy "Users can read their own account"
  on public.users for select to authenticated using ((select auth.uid()) = id);

create policy "Roles are readable by everyone"
  on public.roles for select to anon, authenticated using (true);

create policy "Users can read their own profile"
  on public.player_profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can update their own profile"
  on public.player_profiles for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can insert their own profile"
  on public.player_profiles for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Users can read their own Riot account"
  on public.riot_accounts for select to authenticated using ((select auth.uid()) = user_id);

create policy "Users can read their own role preferences"
  on public.player_role_preferences for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can manage their own role preferences"
  on public.player_role_preferences for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can read their own rank snapshots"
  on public.player_rank_snapshots for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own rank snapshots"
  on public.player_rank_snapshots for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Users can read their own statistics"
  on public.player_statistics for select to authenticated using ((select auth.uid()) = user_id);

grant select on public.roles to anon, authenticated;
grant select on public.users, public.player_profiles, public.riot_accounts,
  public.player_role_preferences, public.player_rank_snapshots, public.player_statistics
  to authenticated;
grant insert, update on public.player_profiles to authenticated;
grant select, insert, update, delete on public.player_role_preferences to authenticated;
grant insert on public.player_rank_snapshots to authenticated;
