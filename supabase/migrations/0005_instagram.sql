-- Automatic Instagram feed.
--
-- instagram_posts: the latest posts, copied into our own storage by the
--   daily sync (apps/admin/api). Public read; only the server writes.
-- instagram_auth: the access token. No read access for anyone through the
--   API. Admins can set it through set_instagram_token(); only the server
--   (service role key) can read it.

create table if not exists public.instagram_posts (
  id text primary key,                         -- Instagram media id
  media_type text not null check (media_type in ('IMAGE', 'VIDEO', 'CAROUSEL_ALBUM')),
  caption text not null default '',
  permalink text not null,
  image_path text not null,                    -- path in the media bucket
  taken_at timestamptz not null,
  sort_order int not null default 0,
  synced_at timestamptz not null default now()
);

alter table public.instagram_posts enable row level security;

drop policy if exists "public read" on public.instagram_posts;
create policy "public read" on public.instagram_posts for select using (true);

grant select on public.instagram_posts to anon, authenticated;

create table if not exists public.instagram_auth (
  id int primary key default 1 check (id = 1),
  access_token text not null,
  expires_at timestamptz,
  last_sync_at timestamptz,
  last_sync_error text,
  updated_at timestamptz not null default now()
);

-- RLS on with no policies: the anon and authenticated roles can't touch it.
alter table public.instagram_auth enable row level security;

-- Admin-only: save a new token pasted into the CMS.
create or replace function public.set_instagram_token(token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can connect Instagram';
  end if;
  if token is null or length(trim(token)) < 20 then
    raise exception 'That does not look like an Instagram access token';
  end if;
  insert into public.instagram_auth (id, access_token, expires_at, last_sync_error, updated_at)
  values (1, trim(token), now() + interval '60 days', null, now())
  on conflict (id) do update
    set access_token = excluded.access_token,
        expires_at = excluded.expires_at,
        last_sync_error = null,
        updated_at = now();
end;
$$;

-- Admin-only: connection status for the CMS, without exposing the token.
create or replace function public.instagram_status()
returns table (connected boolean, expires_at timestamptz, last_sync_at timestamptz, last_sync_error text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can view the Instagram connection';
  end if;
  return query
    select true, a.expires_at, a.last_sync_at, a.last_sync_error from public.instagram_auth a where a.id = 1
    union all
    select false, null::timestamptz, null::timestamptz, null::text
    where not exists (select 1 from public.instagram_auth where id = 1);
end;
$$;

revoke all on function public.set_instagram_token(text) from public, anon;
revoke all on function public.instagram_status() from public, anon;
grant execute on function public.set_instagram_token(text) to authenticated;
grant execute on function public.instagram_status() to authenticated;

-- The server-side sync uses the service role; grant it explicitly since new
-- projects don't add table privileges automatically.
grant select, insert, update, delete on public.instagram_posts, public.instagram_auth to service_role;
