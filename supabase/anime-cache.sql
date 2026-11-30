-- ANIMYRA — future Supabase cache schema (PREPARED, NOT CONNECTED).
--
-- Purpose (next step): cache Jikan/AniList responses in Supabase so the
-- server rarely has to call the upstream APIs at all, and list/detail
-- pages stay fast even when both live sources are down.
--
-- Status 30 Nov 2026: NO Supabase project exists yet and NO keys are
-- configured. Do NOT claim Supabase is connected. To wire this in:
--   1. Create a free project at https://supabase.com/dashboard
--   2. Run this file in the Supabase SQL editor (or `supabase db push`)
--   3. Copy .env.example to .env.local and fill in NEXT_PUBLIC_SUPABASE_URL
--      + NEXT_PUBLIC_SUPABASE_ANON_KEY (+ SUPABASE_SERVICE_ROLE_KEY for the
--      server-only writer, never exposed to the browser)
--   4. Add a server-side read/write in src/lib/supabase-cache.ts used by
--      the /api/anime/* Route Handlers BEFORE they call Jikan/AniList,
--      and have the handlers write fresh upstream results back here.
-- Until then the Route Handlers use Next.js route caching (revalidate) only,
-- and the app works exactly as before without any Supabase keys.
--
-- Notes: metadata/posters only, no video, no scraping. Payloads are the
-- same `Anime` JSON shape the API routes already return. Row-level
-- security: this cache is public read-only data (same as Jikan/AniList);
-- writes are service-role only.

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
  payload jsonb not null,          -- AnimeGenre[]
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 day')
);

-- Public read, service-role-only write.
alter table public.anime_list_cache enable row level security;
alter table public.anime_detail_cache enable row level security;
alter table public.anime_genre_cache enable row level security;

create policy "public read list cache"
  on public.anime_list_cache for select using (true);
create policy "public read detail cache"
  on public.anime_detail_cache for select using (true);
create policy "public read genre cache"
  on public.anime_genre_cache for select using (true);
-- No insert/update/delete policies for the anon role: writes happen only
-- with the service-role key from the server Route Handlers.
