// Client-side data layer for ANIMYRA.
// Hybrid order (1 Dec 2026): SERVER FIRST, BROWSER SECOND.
// The browser calls our own /api/anime/* Route Handlers first — the
// server fetches Jikan -> AniList -> Kitsu with caching, which is the fix for
// them being intermittently unreachable from the user's phone / network.
// BUT the Vercel server itself cannot reach either upstream at all, so
// the server always falls back to the 6 mock anime and the Supabase
// cache stays empty. A real user's browser (e.g. AJ's phone in India)
// CAN reach AniList — proven by the old client-side code showing real
// Upcoming data. So when a server route answers with fromMock: true
// (or available: false), this layer retries DIRECTLY from the browser
// using the same getters in src/lib/jikan.ts (Jikan -> AniList -> Kitsu -> mock).
// When the browser fetch succeeds, the real data is shown and the
// sample-data warning stays hidden; the warning only shows when BOTH
// server and browser fail. A successful browser fetch also fire-and-
// forget POSTs the real items to /api/anime/cache-seed, so the Supabase
// list cache fills from real users' browsers and later loads — even
// during outages — serve real cached anime instead of samples.
// BROWSER FALLBACK IS ANILIST-FIRST: the direct getters are called
// with { anilistFirst: true }. AniList is the one proven reachable
// from real user browsers in India, while Jikan from a browser is
// slow — trying Jikan first would burn its 8s timeout before AniList
// is even tried, on top of the ~16s the server route already spent,
// so first load could take ~30s. AniList-first keeps a successful
// fallback to roughly one AniList round-trip (~1-3s).
// Same function names / return shapes as before, so pages do not change.
// Types still come from src/lib/jikan.ts. The session cache
// (src/lib/anime-cache.ts) is kept client-side: lists still remember the
// cards the user saw, and the detail lookup still falls back to the
// exact card just tapped if the server returns nothing.

import type { Anime, AnimeGenre, ExploreFilters, ExploreResult, AnimeCharacter, AnimeEpisode, EpisodeResult, ScheduleEntry, ScheduleResult } from "@/lib/jikan";
import {
  getTopAnime as directTopAnime,
  getSeasonNow as directSeasonNow,
  getTopFiltered as directTopFiltered,
  getUpcoming as directUpcoming,
  searchAnime as directSearchAnime,
  searchAnimeSuggestions as directSuggestions,
  searchAnimePaged as directSearchPaged,
  getAnimeById as directAnimeById,
  getGenres as directGenres,
  getAiringSchedule as directAiringSchedule,
  getAnimeCharacters as directCharacters,
  getAnimeEpisodes as directEpisodes,
} from "@/lib/jikan";
import { loadCachedAnime, rememberAnime, rememberAnimeList } from "@/lib/anime-cache";

export type { Anime, AnimeGenre, ExploreFilters, ExploreResult, AnimeCharacter, AnimeEpisode, EpisodeResult, ScheduleEntry, ScheduleResult };

async function fetchApi<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`ANIMYRA API ${res.status}`);
  return res.json() as Promise<T>;
}

type ListResult = { data: Anime[]; fromMock: boolean };

/**
 * Fire-and-forget cache seeding. After a browser fetch succeeds where
 * the server only had samples, send the real items to
 * /api/anime/cache-seed so the Supabase list cache fills from real
 * users' browsers. Never awaited, never throws, never blocks rendering;
 * a failed seed simply means the cache stays empty for now.
 */
function seedListCache(
  key: string,
  items: Anime[],
  extra?: { hasNextPage?: boolean; total?: number | null },
): void {
  try {
    if (!items.length) return;
    void fetch("/api/anime/cache-seed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, items, ...(extra ?? {}) }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Seeding is best-effort — a failed seed must never break the page.
  }
}

/**
 * Browser fallback for a list result. When the server only had samples
 * (fromMock), retry the same fetch directly from the browser (AniList ->
 * Jikan -> mock, via src/lib/jikan.ts with { anilistFirst: true }).
 * A real browser result replaces the samples and is seeded into the
 * Supabase cache under `seedKey`; anything else keeps the server's
 * result, so the page never breaks.
 */
async function withBrowserFallback<T extends ListResult>(
  server: T,
  direct: () => Promise<T>,
  seedKey?: string,
  seedExtra?: (live: T) => { hasNextPage?: boolean; total?: number | null } | undefined,
): Promise<T> {
  if (!server.fromMock) return server;
  try {
    const live = await direct();
    if (!live.fromMock && live.data.length) {
      rememberAnimeList(live.data);
      if (seedKey) seedListCache(seedKey, live.data, seedExtra?.(live));
      return live;
    }
  } catch {
    // Browser fallback failed too — keep the server's sample data.
  }
  return server;
}

export async function getTopAnime(limit = 24): Promise<ListResult> {
  const r = await fetchApi<ListResult>(`/api/anime/top?limit=${limit}`);
  rememberAnimeList(r.data);
  return withBrowserFallback(r, () => directTopAnime(limit, { anilistFirst: true }), `top?limit=${limit}`);
}

export async function getSeasonNow(limit = 12): Promise<ListResult> {
  const r = await fetchApi<ListResult>(`/api/anime/season?limit=${limit}`);
  rememberAnimeList(r.data);
  return withBrowserFallback(r, () => directSeasonNow(limit, { anilistFirst: true }), `season?limit=${limit}`);
}

export async function getTopFiltered(params: {
  filter?: string;
  type?: string;
  limit?: number;
}): Promise<ListResult> {
  const limit = params.limit ?? 12;
  const q = new URLSearchParams({ limit: String(limit) });
  if (params.filter) q.set("filter", params.filter);
  if (params.type) q.set("type", params.type);
  const r = await fetchApi<ListResult>(`/api/anime/filtered?${q}`);
  rememberAnimeList(r.data);
  // Seed key must match the server route's cache key exactly:
  // `filtered?filter=${filter}&type=${type}&limit=${limit}`.
  const seedKey = `filtered?filter=${params.filter ?? ""}&type=${params.type ?? ""}&limit=${limit}`;
  return withBrowserFallback(r, () => directTopFiltered({ ...params, limit }, { anilistFirst: true }), seedKey);
}

export async function getUpcoming(limit = 12): Promise<ListResult> {
  const r = await fetchApi<ListResult>(`/api/anime/upcoming?limit=${limit}`);
  rememberAnimeList(r.data);
  return withBrowserFallback(r, () => directUpcoming(limit, { anilistFirst: true }), `upcoming?limit=${limit}`);
}

export async function searchAnime(query: string, genreId?: number): Promise<ListResult> {
  const q = new URLSearchParams({ q: query, limit: "24" });
  if (genreId) q.set("genres", String(genreId));
  const r = await fetchApi<ExploreResult>(`/api/anime/search?${q}`);
  rememberAnimeList(r.data);
  return withBrowserFallback(
    { data: r.data, fromMock: r.fromMock },
    () => directSearchAnime(query, genreId, { anilistFirst: true }),
    `search?${q.toString()}`,
  );
}

export async function searchAnimeSuggestions(query: string): Promise<Anime[]> {
  if (query.trim().length < 2) return [];
  const r = await fetchApi<{ data: Anime[] }>(
    `/api/anime/suggestions?q=${encodeURIComponent(query.trim())}`,
  );
  rememberAnimeList(r.data);
  if (r.data.length) return r.data;
  // Server had nothing (its response strips fromMock, and an empty list
  // is the only certain tell): try the browser directly.
  try {
    const live = await directSuggestions(query, { anilistFirst: true });
    if (!live.fromMock && live.data.length) {
      rememberAnimeList(live.data);
      return live.data;
    }
  } catch {
    // Keep the server's empty list.
  }
  return r.data;
}

export async function searchAnimePaged(
  filters: ExploreFilters,
  page = 1,
  limit = 24,
): Promise<ExploreResult> {
  const q = new URLSearchParams({ limit: String(limit), page: String(page) });
  if (filters.q?.trim()) q.set("q", filters.q.trim());
  if (filters.genreIds?.length) q.set("genres", filters.genreIds.join(","));
  if (filters.year) q.set("year", String(filters.year));
  if (filters.season) q.set("season", filters.season);
  if (filters.type) q.set("type", filters.type);
  if (filters.status) q.set("status", filters.status);
  if (filters.minScore != null) q.set("minScore", String(filters.minScore));
  if (filters.sort) q.set("sort", filters.sort);
  if (filters.studio?.trim()) q.set("studio", filters.studio.trim());
  const r = await fetchApi<ExploreResult>(`/api/anime/search?${q}`);
  rememberAnimeList(r.data);
  // Seed key must match the server route's cache key: `search?` + the
  // same query string it received.
  return withBrowserFallback(
    r,
    () => directSearchPaged(filters, page, limit, { anilistFirst: true }),
    `search?${q.toString()}`,
    (live) => ({ hasNextPage: live.hasNextPage, total: live.total }),
  );
}

export async function getAnimeById(
  id: string,
): Promise<{ data: Anime | null; fromMock: boolean }> {
  try {
    const r = await fetchApi<{ data: Anime | null; fromMock: boolean }>(
      `/api/anime/${encodeURIComponent(id)}`,
    );
    if (r.data && !r.fromMock) {
      rememberAnime(r.data);
      return r;
    }
    // Server had nothing real (samples, or null): try the browser
    // directly — AniList -> Jikan by id -> card just tapped — before
    // falling back to the session cache.
    try {
      const live = await directAnimeById(id, { anilistFirst: true });
      if (live.data) {
        rememberAnime(live.data);
        return live;
      }
    } catch {
      // Fall through to the session cache / server result below.
    }
    if (r.data) {
      rememberAnime(r.data);
      return r;
    }
    // Server returned nothing (both live sources failed server-side):
    // fall back to the exact card the user just tapped, never "not found".
    const cached = loadCachedAnime(id);
    if (cached) return { data: cached, fromMock: false };
    return r;
  } catch {
    // Our own API unreachable: try the browser directly first, then the
    // card just tapped, else null (detail page shows "not found" with a
    // retry button) — never throw, so the page never sticks on "Loading…".
    try {
      const live = await directAnimeById(id, { anilistFirst: true });
      if (live.data) {
        rememberAnime(live.data);
        return live;
      }
    } catch {
      // Fall through to the session cache below.
    }
    const cached = loadCachedAnime(id);
    return { data: cached, fromMock: true };
  }
}

export async function getGenres(): Promise<AnimeGenre[]> {
  const r = await fetchApi<{ data: AnimeGenre[] }>("/api/anime/genres");
  if (r.data.length > 6) return r.data;
  // The server route strips fromMock, so a short list is the tell: the
  // mock-derived genre list has only the 5 genres of the 6 built-in
  // anime. Try the browser directly and keep the longer real list.
  try {
    const live = await directGenres({ anilistFirst: true });
    if (!live.fromMock && live.data.length > r.data.length) return live.data;
  } catch {
    // Keep the server's list.
  }
  return r.data;
}

// Phase 3 — airing schedule with exact airing times (countdowns).
// Server first; when it reports unavailable, the browser retries
// directly (AniList AiringSchedule, then Jikan /schedules).
export async function getAiringSchedule(days = 7): Promise<ScheduleResult> {
  try {
    const r = await fetchApi<ScheduleResult>(`/api/anime/schedule?days=${days}`);
    if (r.available && r.data.length) return r;
    try {
      const live = await directAiringSchedule(days);
      if (live.available && live.data.length) return live;
    } catch {
      // Keep the server's result.
    }
    return r;
  } catch {
    try {
      return await directAiringSchedule(days);
    } catch {
      return { data: [], available: false };
    }
  }
}

// Phase 2, Step 2 — detail page extras. Server first; when it reports
// unavailable, the browser retries directly (AniList -> Jikan for
// characters; episodes are Jikan-only, so no AniList variant exists).
export async function getAnimeCharacters(
  id: string,
): Promise<{ data: AnimeCharacter[]; available: boolean }> {
  try {
    const r = await fetchApi<{ data: AnimeCharacter[]; available: boolean }>(
      `/api/anime/${encodeURIComponent(id)}/characters`,
    );
    if (r.available) return r;
    try {
      const live = await directCharacters(id, { anilistFirst: true });
      if (live.available) return live;
    } catch {
      // Keep the server's result.
    }
    return r;
  } catch {
    try {
      return await directCharacters(id, { anilistFirst: true });
    } catch {
      return { data: [], available: false };
    }
  }
}

export async function getAnimeEpisodes(
  id: string,
  page = 1,
): Promise<EpisodeResult> {
  try {
    const r = await fetchApi<EpisodeResult>(
      `/api/anime/${encodeURIComponent(id)}/episodes?page=${page}`,
    );
    if (r.available) return r;
    try {
      const live = await directEpisodes(id, page);
      if (live.available) return live;
    } catch {
      // Keep the server's result.
    }
    return r;
  } catch {
    try {
      return await directEpisodes(id, page);
    } catch {
      return { data: [], hasNextPage: false, lastPage: page, available: false };
    }
  }
}
