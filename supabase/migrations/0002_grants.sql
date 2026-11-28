-- Table privileges for the Data API roles.
--
-- Newer Supabase projects don't grant table access to `anon` and
-- `authenticated` automatically. These grants only open the door;
-- the row-level security policies in 0001_init.sql still decide which
-- rows each role can actually read or change.

grant usage on schema public to anon, authenticated;

grant select on
  public.profile, public.projects, public.experience,
  public.skill_groups, public.photos, public.showcase
to anon, authenticated;

grant insert, update, delete on
  public.profile, public.projects, public.experience,
  public.skill_groups, public.photos, public.showcase
to authenticated;

grant select on public.admins to authenticated;

grant execute on function public.is_admin() to anon, authenticated;
