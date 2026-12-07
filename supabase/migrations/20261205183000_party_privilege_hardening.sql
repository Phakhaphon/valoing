revoke all on table public.parties, public.party_members,
  public.party_role_requirements, public.party_invite_secrets,
  public.party_activity_logs, public.party_join_attempts
  from public, anon, authenticated;

grant select on public.parties, public.party_members,
  public.party_role_requirements, public.party_activity_logs to authenticated;
