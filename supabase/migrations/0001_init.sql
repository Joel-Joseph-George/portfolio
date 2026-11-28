-- Portfolio content schema.
-- Run this once in the Supabase SQL editor (or `supabase db push`).
--
-- Security model:
--   * Anyone (the anon key in the browser and the portfolio build) can READ
--     published content.
--   * Only users listed in public.admins can WRITE. Turn off sign-ups in
--     Auth settings, create your one user, then insert their id into admins.

-- ---------------------------------------------------------------- helpers

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- tables

create table if not exists public.profile (
  id int primary key default 1 check (id = 1),  -- single row
  name text not null,
  short_name text not null,
  role text not null,
  headline text not null,
  intro text not null,
  status_text text not null default '',
  open_to_work boolean not null default true,
  location text not null default '',
  timezone text not null default '',
  email text not null,
  github_url text,
  linkedin_url text,
  instagram_url text,
  beyond_intro text not null default '',
  contact_heading text not null default '',
  portrait_path text,
  cv_path text,
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id text primary key default gen_random_uuid()::text,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title text not null,
  kind text not null check (kind in ('personal', 'work')),
  status text not null default 'live' check (status in ('live', 'paused', 'archived', 'in-progress')),
  role text not null default '',
  period text not null default '',
  summary text not null,
  stack text[] not null default '{}',
  links jsonb not null default '[]',
  metrics jsonb not null default '[]',
  featured boolean not null default false,
  sort_order int not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.experience (
  id text primary key default gen_random_uuid()::text,
  title text not null,
  org text not null,
  location text not null default '',
  period text not null,
  kind text not null check (kind in ('job', 'education')),
  summary text not null default '',
  sort_order int not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.skill_groups (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  icon text not null default 'code',
  items jsonb not null default '[]',
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.photos (
  id text primary key default gen_random_uuid()::text,
  storage_path text not null,
  caption text not null default '',
  alt text not null default '',
  width int,
  height int,
  layout text not null default 'normal' check (layout in ('normal', 'tall', 'wide')),
  sort_order int not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.showcase (
  id text primary key default gen_random_uuid()::text,
  kind text not null check (kind in ('video', 'design', 'other')),
  title text not null,
  subtitle text not null default '',
  url text not null default '',
  sort_order int not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['profile', 'projects', 'experience', 'skill_groups', 'photos', 'showcase'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$s', t);
    execute format('create trigger touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- row level security

alter table public.admins enable row level security;
alter table public.profile enable row level security;
alter table public.projects enable row level security;
alter table public.experience enable row level security;
alter table public.skill_groups enable row level security;
alter table public.photos enable row level security;
alter table public.showcase enable row level security;

-- admins: a signed-in user can only see whether they themselves are an admin.
drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins for select to authenticated using (user_id = auth.uid());

-- Public reads. Tables with a `published` flag hide drafts from everyone but admins.
drop policy if exists "public read" on public.profile;
create policy "public read" on public.profile for select using (true);

drop policy if exists "public read" on public.skill_groups;
create policy "public read" on public.skill_groups for select using (true);

do $$
declare t text;
begin
  foreach t in array array['projects', 'experience', 'photos', 'showcase'] loop
    execute format('drop policy if exists "public read" on public.%I', t);
    execute format('create policy "public read" on public.%I for select using (published or public.is_admin())', t);
  end loop;
end $$;

-- Admin writes on every content table.
do $$
declare t text;
begin
  foreach t in array array['profile', 'projects', 'experience', 'skill_groups', 'photos', 'showcase'] loop
    execute format('drop policy if exists "admin insert" on public.%I', t);
    execute format('create policy "admin insert" on public.%I for insert to authenticated with check (public.is_admin())', t);
    execute format('drop policy if exists "admin update" on public.%I', t);
    execute format('create policy "admin update" on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('drop policy if exists "admin delete" on public.%I', t);
    execute format('create policy "admin delete" on public.%I for delete to authenticated using (public.is_admin())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- storage

-- Public bucket for photos, the portrait and the CV. 5 MB per file keeps
-- well inside the 1 GB free tier; the CMS compresses images before upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/avif', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media public read" on storage.objects;
create policy "media public read" on storage.objects for select using (bucket_id = 'media');

drop policy if exists "media admin insert" on storage.objects;
create policy "media admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_admin());

drop policy if exists "media admin update" on storage.objects;
create policy "media admin update" on storage.objects for update to authenticated using (bucket_id = 'media' and public.is_admin());

drop policy if exists "media admin delete" on storage.objects;
create policy "media admin delete" on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_admin());
