-- ANIMYRA — Supabase cache schema (WIRED IN CODE, NOT YET CONNECTED).
--
-- Purpose: cache Jikan/AniList responses in Supabase so the server rarely
-- has to call the upstream APIs at all, and list/detail pages stay fast
-- even when both live sources are down.
--
-- Status 30 Nov 2026: the wiring is DONE in src/lib/supabase-cache.ts
-- and every /api/anime/* Route Handler reads/writes these tables through
-- it (fresh entry served first, fresh non-mock upstream results written
-- back, stale real entries served instead of the mock when upstreams
-- fail, mock results never cached). But NO Supabase project exists yet
-- and NO keys are configured, so the helpers are graceful no-ops and the
-- app behaves exactly as before. To activate the cache:
--   1. Create a free project at https://supabase.com/dashboard
--   2. Run this file in the Supabase SQL editor (or `supabase db push`)
--   3. Copy .env.example to .env.local and fill in NEXT_PUBLIC_SUPABASE_URL
--      + NEXT_PUBLIC_SUPABASE_ANON_KEY + SUPABASE_SERVICE_ROLE_KEY
--      (service-role key is server-only, never exposed to the browser)
--   4. Add the same three env vars to the Vercel project (Settings ->
--      Environment Variables) and redeploy.
-- Until then the Route Handlers use Next.js route caching (revalidate)
-- only, and the app works exactly as before without any Supabase keys.
--
-- Notes: metadata/posters only, no video, no scraping. Payloads are the
-- same JSON shapes the API routes already return. Row-level security:
-- this cache is public read-only data (same as Jikan/AniList); writes
-- are service-role only.

-- One row per cached list query (top, season, upcoming, filtered, search).
-- cache_key is the full /api/anime/* path + query string, e.g.
-- "top?limit=18" or "search?q=frieren&page=1&limit=24".
create table if not exists public.anime_list_cache (
  cache_key text primary key,
  payload jsonb not null,          -- { data: Anime[], fromMock, hasNextPage?, total? }
  source text not null default 'jikan', -- 'jikan' | 'anilist' | 'mock'
  from_mock boolean not null default false,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 hour')
);
create index if not exists anime_list_cache_expires_idx
  on public.anime_list_cache (expires_at);

-- One row per anime detail, keyed by the id used in the URL: a MAL id
-- (e.g. 52991) or a synthetic AniList id (1000000 + AniList id).
create table if not exists public.anime_detail_cache (
  mal_id text primary key,
  payload jsonb not null,          -- one Anime object
  source text not null default 'jikan',
  from_mock boolean not null default false,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 hour')
);
create index if not exists anime_detail_cache_expires_idx
  on public.anime_detail_cache (expires_at);

-- Genre list (changes almost never; cached for a day upstream).
create table if not exists public.anime_genre_cache (
  id integer primary key,          -- single row, id = 1
  payload jsonb not null,          -- { data: AnimeGenre[], fromMock }
  source text not null default 'upstream',
  from_mock boolean not null default false,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 day')
);

-- One row per anime's character list, keyed like the detail cache.
create table if not exists public.anime_character_cache (
  mal_id text primary key,
  payload jsonb not null,          -- { data: AnimeCharacter[], available }
  source text not null default 'upstream',
  from_mock boolean not null default false,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 hour')
);
create index if not exists anime_character_cache_expires_idx
  on public.anime_character_cache (expires_at);

-- One row per episode-list page: key is "<id>?page=<n>".
create table if not exists public.anime_episode_cache (
  cache_key text primary key,
  payload jsonb not null,          -- { data: AnimeEpisode[], hasNextPage, lastPage, available }
  source text not null default 'upstream',
  from_mock boolean not null default false,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 hour')
);
create index if not exists anime_episode_cache_expires_idx
  on public.anime_episode_cache (expires_at);

-- Public read, service-role-only write.
alter table public.anime_list_cache enable row level security;
alter table public.anime_detail_cache enable row level security;
alter table public.anime_genre_cache enable row level security;
alter table public.anime_character_cache enable row level security;
alter table public.anime_episode_cache enable row level security;

drop policy if exists "public read list cache" on public.anime_list_cache;
create policy "public read list cache"
  on public.anime_list_cache for select using (true);
drop policy if exists "public read detail cache" on public.anime_detail_cache;
create policy "public read detail cache"
  on public.anime_detail_cache for select using (true);
drop policy if exists "public read genre cache" on public.anime_genre_cache;
create policy "public read genre cache"
  on public.anime_genre_cache for select using (true);
drop policy if exists "public read character cache" on public.anime_character_cache;
create policy "public read character cache"
  on public.anime_character_cache for select using (true);
drop policy if exists "public read episode cache" on public.anime_episode_cache;
create policy "public read episode cache"
  on public.anime_episode_cache for select using (true);
-- No insert/update/delete policies for the anon role: writes happen only
-- with the service-role key from the server Route Handlers.
