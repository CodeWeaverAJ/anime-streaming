// Supabase anime cache — SERVER ONLY. Never import from a client
// component ("use client") or from src/lib/api-client.ts.
// The /api/anime/* Route Handlers read this cache first and write fresh
// NON-MOCK upstream results back to it, so real anime stays available
// even while Jikan and AniList are both down (the outage seen on the live
// site on 30 Nov 2026). Reads use the anon key (public-read RLS); writes
// use SUPABASE_SERVICE_ROLE_KEY (server only, never exposed to the
// browser). With no keys configured every helper is a graceful no-op
// returning null / doing nothing, and the app behaves exactly as before
// (upstream fetch -> mock fallback). No crash, no build error.
//
// Tables (see supabase/anime-cache.sql): anime_list_cache,
// anime_detail_cache, anime_genre_cache, anime_character_cache,
// anime_episode_cache. All share the same columns: key, payload jsonb,
// source, from_mock, fetched_at, expires_at.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// URL must be a real http(s) URL, not the placeholder from .env.example.
const urlConfigured = Boolean(
  supabaseUrl &&
    supabaseUrl.startsWith("http") &&
    !supabaseUrl.includes("placeholder"),
);
const anonConfigured = Boolean(
  anonKey && anonKey !== "placeholder-anon-key" && !anonKey.includes("placeholder"),
);
const serviceConfigured = Boolean(
  serviceRoleKey &&
    serviceRoleKey !== "placeholder-service-role-key" &&
    !serviceRoleKey.includes("placeholder"),
);

/** True when the cache can be read (anon key, or service-role as fallback). */
export const isSupabaseCacheConfigured = urlConfigured && (anonConfigured || serviceConfigured);

let readClient: SupabaseClient | null | undefined;
let writeClient: SupabaseClient | null | undefined;

// Pass cache: "no-store" so Next.js never caches Supabase reads inside
// Route Handlers (a stale fetch cache would defeat the expiry checks).
function noStoreFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  return fetch(input, { ...init, cache: "no-store" });
}

function getReadClient(): SupabaseClient | null {
  if (readClient !== undefined) return readClient;
  const key = anonConfigured ? anonKey : serviceConfigured ? serviceRoleKey : null;
  readClient =
    urlConfigured && key
      ? createClient(supabaseUrl as string, key as string, {
          global: { fetch: noStoreFetch as typeof fetch },
        })
      : null;
  return readClient;
}

function getWriteClient(): SupabaseClient | null {
  if (writeClient !== undefined) return writeClient;
  writeClient =
    urlConfigured && serviceConfigured
      ? createClient(supabaseUrl as string, serviceRoleKey as string, {
          global: { fetch: noStoreFetch as typeof fetch },
        })
      : null;
  return writeClient;
}

interface CacheRow {
  payload: unknown;
  fromMock: boolean;
  expiresAt: number; // epoch ms
}

async function readRow(
  table: string,
  keyColumn: string,
  key: string | number,
): Promise<CacheRow | null> {
  const client = getReadClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from(table)
      .select("payload, from_mock, expires_at")
      .eq(keyColumn, key)
      .maybeSingle();
    if (error || !data) return null;
    return {
      payload: data.payload,
      fromMock: Boolean(data.from_mock),
      expiresAt: new Date(data.expires_at as string).getTime(),
    };
  } catch {
    // Supabase down / network error: behave as if there is no cache.
    return null;
  }
}

async function writeRow(
  table: string,
  keyColumn: string,
  key: string | number,
  payload: unknown,
  source: string,
  ttlSeconds: number,
): Promise<boolean> {
  const client = getWriteClient();
  if (!client) return false; // No service-role key: writes are a no-op.
  try {
    const now = new Date();
    const expires = new Date(now.getTime() + ttlSeconds * 1000);
    const { error } = await client.from(table).upsert(
      {
        [keyColumn]: key,
        payload,
        source,
        from_mock: false, // Only real (non-mock) results are ever written.
        fetched_at: now.toISOString(),
        expires_at: expires.toISOString(),
      },
      { onConflict: keyColumn },
    );
    if (error) {
      console.error(`[supabase-cache] write failed (${table}):`, error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[supabase-cache] write failed (${table}):`, err);
    return false;
  }
}

/**
 * Browser-seed write for the list cache (POST /api/anime/cache-seed).
 * Same table/columns as withCache's writes, source "browser-seed", so a
 * later server read serves these real items instead of the mock while
 * the upstreams are down. The caller must already have validated that
 * the payload is real (non-mock) list data — this helper trusts it.
 * Returns false (never throws) when the service-role key is missing or
 * the write fails, so the API route can report { saved: 0 } honestly.
 */
export async function seedListCache(
  key: string,
  payload: unknown,
  ttlSeconds: number,
): Promise<boolean> {
  return writeRow("anime_list_cache", "cache_key", key, payload, "browser-seed", ttlSeconds);
}

/**
 * Cache-first wrapper for one API result.
 *  1. Fresh cached entry (not expired) -> serve it, no upstream call.
 *  2. Miss / expired -> call fetchFresh(); if the result is cacheable
 *     (real, non-mock — see isCacheable) write it back, then return it.
 *  3. fetchFresh() fell back to mock, or threw, and a stale REAL entry
 *     exists -> serve the stale entry instead of the mock.
 *  4. Otherwise return fetchFresh()'s result (mock) or rethrow.
 * With no Supabase keys configured this is just fetchFresh().
 */
export async function withCache<T>(
  table: string,
  keyColumn: string,
  key: string | number,
  ttlSeconds: number,
  source: string,
  fetchFresh: () => Promise<T>,
  isCacheable: (value: T) => boolean,
): Promise<T> {
  const row = await readRow(table, keyColumn, key);
  if (row && row.expiresAt > Date.now()) {
    return row.payload as T;
  }
  const stale = row; // Expired entry, if any — the fallback in steps 3/4.
  try {
    const value = await fetchFresh();
    if (isCacheable(value)) {
      await writeRow(table, keyColumn, key, value, source, ttlSeconds);
    } else if (stale && !stale.fromMock) {
      return stale.payload as T;
    }
    return value;
  } catch (err) {
    if (stale && !stale.fromMock) return stale.payload as T;
    throw err;
  }
}

// --- Admin stats (Phase 9) — SERVER ONLY, service-role client. ---
// Row counts + latest fetch per cache table, and user/library totals.
// Returns nulls when the service-role key (or a table) is missing, so
// the admin page can say what is not set up instead of crashing.

export interface CacheTableStats {
  table: string;
  rows: number | null;
  latestFetchedAt: string | null;
}

export interface AdminStats {
  cacheConfigured: boolean;
  serviceKeyConfigured: boolean;
  cache: CacheTableStats[];
  users: { profiles: number | null; libraryRows: number | null };
}

const CACHE_TABLES = [
  "anime_list_cache",
  "anime_detail_cache",
  "anime_genre_cache",
  "anime_character_cache",
  "anime_episode_cache",
];

export async function getAdminStats(): Promise<AdminStats> {
  const stats: AdminStats = {
    cacheConfigured: isSupabaseCacheConfigured,
    serviceKeyConfigured: serviceConfigured,
    cache: CACHE_TABLES.map((table) => ({ table, rows: null, latestFetchedAt: null })),
    users: { profiles: null, libraryRows: null },
  };
  const client = getWriteClient();
  if (!client) return stats;
  // Alias after the null guard: TS does not carry the narrowing into
  // the nested helper functions below.
  const db: SupabaseClient = client;
  async function countRows(
    table: string,
  ): Promise<{ rows: number | null; latestFetchedAt: string | null }> {
    try {
      const { data, count, error } = await db
        .from(table)
        .select("fetched_at", { count: "exact" })
        .order("fetched_at", { ascending: false })
        .limit(1);
      if (error) return { rows: null, latestFetchedAt: null };
      return {
        rows: count ?? null,
        latestFetchedAt: (data?.[0]?.fetched_at as string | undefined) ?? null,
      };
    } catch {
      return { rows: null, latestFetchedAt: null };
    }
  }
  async function countOnly(table: string): Promise<number | null> {
    try {
      const { count, error } = await db
        .from(table)
        .select("id", { count: "exact", head: true });
      return error ? null : (count ?? null);
    } catch {
      return null;
    }
  }
  stats.cache = await Promise.all(
    CACHE_TABLES.map(async (table) => ({ table, ...(await countRows(table)) })),
  );
  stats.users.profiles = await countOnly("profiles");
  stats.users.libraryRows = await countOnly("user_library");
  return stats;
}
