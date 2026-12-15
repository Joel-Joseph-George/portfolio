# Portfolio

Personal portfolio plus a small CMS to edit it, all on free tiers.

```
apps/web        Astro, static portfolio. Reads Supabase at build time.
apps/admin      React + Vite CMS. Talks to Supabase from the browser.
  api/          Two Vercel functions: publish (deploy hook) and keepalive (daily cron).
packages/shared Zod schemas, types and seed content used by both apps.
supabase/       Schema + row-level security (migrations/) and seed data (seed.sql).
mockups/        The approved HTML design.
```

## Run locally

```bash
pnpm install
pnpm dev:web      # http://localhost:4321, uses seed content until Supabase is configured
pnpm dev:admin    # http://localhost:5174, needs apps/admin/.env
```

## One-time setup

### 1. Supabase (free)

1. Create a project at supabase.com.
2. SQL editor: run `supabase/migrations/0001_init.sql`, then `0002_grants.sql`, `0003_hero_slideshow.sql`, `0004_photography_instagram.sql`, `0005_instagram.sql`, `0006_creative_toolkit.sql` and `0007_convert_it_1_0.sql` (all in `supabase/migrations/`), then `supabase/seed.sql`.
3. Authentication → Sign In / Providers: turn **off** "Allow new users to sign up".
4. Authentication → Users → Add user: create your login (email + password).
5. Make that user an admin (SQL editor, use the id from the Users list):
   ```sql
   insert into public.admins (user_id) values ('YOUR-USER-ID');
   ```
6. Project settings → API: copy the project URL and the `anon` public key.

### 2. Local env files

- `apps/web/.env`: `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`
- `apps/admin/.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

See each app's `.env.example`.

### 3. Vercel (Hobby, free): two projects from the same GitHub repo

**Portfolio**: root directory `apps/web`, framework Astro.
Env: `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`.
Then Settings → Git → Deploy Hooks: create one (branch `main`) and copy its URL.

**CMS**: root directory `apps/admin`, framework Vite.
Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`DEPLOY_HOOK_URL` (from the portfolio project), `CRON_SECRET` (any long random string),
`SUPABASE_SERVICE_ROLE_KEY` (Supabase → API keys → secret key; server-only, needed for the Instagram sync).

The CMS's `vercel.json` registers one daily cron (`/api/daily`). It keeps the free Supabase project awake, syncs Instagram, and rebuilds the portfolio when the feed changed.

### 4. Instagram feed (optional)

The photography account's latest 12 posts show under "Latest on Instagram". Images are copied into Supabase storage, so the site never relies on Instagram's expiring image links.

1. Switch the Instagram account to a **Creator** (or Business) account.
2. developers.facebook.com → Create app → Instagram → "API setup with Instagram login" → Add account → Generate token.
3. CMS → Instagram → paste the token → Save → **Sync now**.

The token lasts 60 days; the daily job renews it automatically.

## How editing works

1. Sign in to the CMS and edit. Saves go straight to Supabase.
2. Press **Publish site**. The CMS calls `/api/publish`, which checks you're an admin and triggers the portfolio's deploy hook.
3. Vercel rebuilds the static site from Supabase in about a minute.

Images are resized to 2400px WebP (portrait: 2000px) in the browser before upload, which keeps storage well inside the 1 GB free tier.

## Changing the content model

Edit `packages/shared/src/schema.ts`, add a matching migration in `supabase/migrations/`, and update the CMS field config in `apps/admin/src/sections/`. To regenerate the seed SQL from `seed.ts`:

```bash
pnpm --filter @portfolio/shared seed:sql
```
