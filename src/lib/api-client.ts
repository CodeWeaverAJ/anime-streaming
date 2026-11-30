// Client-side data layer for ANIMYRA.
// The browser ONLY talks to our own /api/anime/* Route Handlers — never to
// api.jikan.moe or graphql.anilist.co directly. Those upstream APIs are
// fetched server-side (src/lib/jikan.ts / src/lib/anilist.ts), which is the
// fix for them being intermittently unreachable from the user's phone /
// network: the Vercel server fetches them instead, with caching.
// Same function names / return shapes as the old direct lib/jikan.ts
// imports, so pages only change their import line. Types still come from
// src/lib/jikan.ts (type-only import, erased at compile time).
// The session cache (src/lib/anime-cache.ts) is kept client-side: lists
// still remember the cards the user saw, and the detail lookup still falls
// back to the exact card just tapped if the server returns nothing.

import type { Anime, AnimeGenre, ExploreFilters, ExploreResult, AnimeCharacter, AnimeEpisode, EpisodeResult, ScheduleEntry, ScheduleResult } from "@/lib/jikan";
import { loadCachedAnime, rememberAnime, rememberAnimeList } from "@/lib/anime-cache";

export type { Anime, AnimeGenre, ExploreFilters, ExploreResult, AnimeCharacter, AnimeEpisode, EpisodeResult, ScheduleEntry, ScheduleResult };

async function fetchApi<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`ANIMYRA API ${res.status}`);
  return res.json() as Promise<T>;
}

type ListResult = { data: Anime[]; fromMock: boolean };

export async function getTopAnime(limit = 24): Promise<ListResult> {
  const r = await fetchApi<ListResult>(`/api/anime/top?limit=${limit}`);
  rememberAnimeList(r.data);
  return r;
}

export async function getSeasonNow(limit = 12): Promise<ListResult> {
  const r = await fetchApi<ListResult>(`/api/anime/season?limit=${limit}`);
  rememberAnimeList(r.data);
  return r;
}

export async function getTopFiltered(params: {
  filter?: string;
  type?: string;
  limit?: number;
}): Promise<ListResult> {
  const q = new URLSearchParams({ limit: String(params.limit ?? 12) });
  if (params.filter) q.set("filter", params.filter);
  if (params.type) q.set("type", params.type);
  const r = await fetchApi<ListResult>(`/api/anime/filtered?${q}`);
  rememberAnimeList(r.data);
  return r;
}

export async function getUpcoming(limit = 12): Promise<ListResult> {
  const r = await fetchApi<ListResult>(`/api/anime/upcoming?limit=${limit}`);
  rememberAnimeList(r.data);
  return r;
}

export async function searchAnime(query: string, genreId?: number): Promise<ListResult> {
  const q = new URLSearchParams({ q: query, limit: "24" });
  if (genreId) q.set("genres", String(genreId));
  const r = await fetchApi<ExploreResult>(`/api/anime/search?${q}`);
  rememberAnimeList(r.data);
  return { data: r.data, fromMock: r.fromMock };
}

export async function searchAnimeSuggestions(query: string): Promise<Anime[]> {
  if (query.trim().length < 2) return [];
  const r = await fetchApi<{ data: Anime[] }>(
    `/api/anime/suggestions?q=${encodeURIComponent(query.trim())}`,
  );
  rememberAnimeList(r.data);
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
  return r;
}

export async function getAnimeById(
  id: string,
): Promise<{ data: Anime | null; fromMock: boolean }> {
  try {
    const r = await fetchApi<{ data: Anime | null; fromMock: boolean }>(
      `/api/anime/${encodeURIComponent(id)}`,
    );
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
    // Our own API unreachable: fall back to the card just tapped, else
    // null (detail page shows "not found" with a retry button) — never
    // throw, so the page never sticks on "Loading…".
    const cached = loadCachedAnime(id);
    return { data: cached, fromMock: true };
  }
}

export async function getGenres(): Promise<AnimeGenre[]> {
  const r = await fetchApi<{ data: AnimeGenre[] }>("/api/anime/genres");
  return r.data;
}

// Phase 3 — airing schedule with exact airing times (countdowns).
export async function getAiringSchedule(days = 7): Promise<ScheduleResult> {
  try {
    return await fetchApi<ScheduleResult>(`/api/anime/schedule?days=${days}`);
  } catch {
    return { data: [], available: false };
  }
}

// Phase 2, Step 2 — detail page extras, via our own /api routes only.
export async function getAnimeCharacters(
  id: string,
): Promise<{ data: AnimeCharacter[]; available: boolean }> {
  try {
    return await fetchApi<{ data: AnimeCharacter[]; available: boolean }>(
      `/api/anime/${encodeURIComponent(id)}/characters`,
    );
  } catch {
    return { data: [], available: false };
  }
}

export async function getAnimeEpisodes(
  id: string,
  page = 1,
): Promise<EpisodeResult> {
  try {
    return await fetchApi<EpisodeResult>(
      `/api/anime/${encodeURIComponent(id)}/episodes?page=${page}`,
    );
  } catch {
    return { data: [], hasNextPage: false, lastPage: page, available: false };
  }
}
