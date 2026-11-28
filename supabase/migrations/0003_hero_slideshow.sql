-- Hero slideshow: 2–4 photos shown on tablet and desktop.
-- `portrait_path` stays as the small round profile picture used on phones.

alter table public.profile
  add column if not exists hero_paths text[] not null default '{}';

alter table public.profile
  drop constraint if exists hero_paths_max_4;

alter table public.profile
  add constraint hero_paths_max_4 check (cardinality(hero_paths) <= 4);
