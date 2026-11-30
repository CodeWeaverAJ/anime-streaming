-- ANIMYRA user library — Phase 4 (accounts + My Library).
-- Run this in the Supabase SQL Editor (same project as anime-cache.sql).
-- Safe to run more than once: every statement is IF NOT EXISTS / OR REPLACE.
--
-- Tables:
--   profiles      — one row per auth user (display name).
--   user_library  — one row per (user, anime): status, progress, favourite.
-- Row Level Security: a user can only read/write their own rows.
-- Auth must be enabled in the Supabase dashboard (Authentication ->
-- Providers -> Email ON; Google optional). No service-role key is used
-- by the browser — the anon key + RLS is the whole security model.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.user_library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mal_id integer not null,
  title text not null,
  image_url text not null default '',
  score numeric,
  total_episodes integer,
  status text not null default 'Plan to Watch'
    check (status in ('Watching', 'Completed', 'Plan to Watch', 'On Hold', 'Dropped')),
  progress integer not null default 0 check (progress >= 0),
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, mal_id)
);

create index if not exists user_library_user_idx on public.user_library (user_id, updated_at desc);
create index if not exists user_library_status_idx on public.user_library (user_id, status);

alter table public.profiles enable row level security;
alter table public.user_library enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own library" on public.user_library;
create policy "own library" on public.user_library
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
