insert into public.users (id, email)
select id, email
from auth.users
on conflict (id) do nothing;

insert into public.player_profiles (user_id, display_name)
select
  auth_user.id,
  case
    when char_length(profile_name) < 2 then 'Player'
    else profile_name
  end
from (
  select
    id,
    left(
      coalesce(
        nullif(trim(raw_user_meta_data ->> 'display_name'), ''),
        nullif(split_part(coalesce(email, ''), '@', 1), ''),
        'Player'
      ),
      40
    ) as profile_name
  from auth.users
) as auth_user
on conflict (user_id) do nothing;
