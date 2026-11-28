-- A second Instagram account for photography and video.
-- `instagram_url` stays as the personal account.

alter table public.profile
  add column if not exists photography_instagram_url text;
