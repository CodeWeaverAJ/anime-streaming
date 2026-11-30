// Jikan API (https://api.jikan.moe/v4) — free, public, no key needed.
// SERVER FIRST, BROWSER SECOND (1 Dec 2026): the /api/anime/* Route
// Handlers call this module server-side, and the browser calls our own
// /api/anime/* routes first (see src/lib/api-client.ts). But the Vercel
// server cannot reach Jikan or AniList at all, while a real user's
// browser often can — so when a server route answers with mock data,
// api-client.ts retries these same getters DIRECTLY from the browser as
// a fallback, and seeds the real results into the Supabase cache.
// Every fetch below has a mock-data fallback so the page never breaks if
// the API is down or rate-limited (429).
// Fallback order (server routes): Jikan first, then AniList GraphQL
// (no key), then Kitsu (no key, the reliable one when the other two are
// blocked), then the session cache of anime already seen in a list
// (client-side, in getAnimeById via api-client.ts), then the built-in
// mock anime. The order is a PREFERENCE, not a wait: the sources race
// in parallel (see raceFirst), so a dead source never costs its full
// 8s timeout before the next one is tried. fromMock is true ONLY when
// the mock is used — AniList or Kitsu success means live data, so no
// sample-data warning is shown.
// BROWSER FALLBACK order (api-client.ts only, via { anilistFirst: true }):
// AniList first, then Kitsu, then Jikan. AniList is the one proven
// reachable from real user browsers in India, Kitsu is the reliable
// fallback when AniList is also blocked, and Jikan from a browser is
// slow — trying Jikan first would burn its 8s timeout before the others
// are even tried, on top of the ~16s the server route already spent.
// Kitsu ids live at synthetic mal_id 2,000,000+ (see kitsu.ts) and must
// never be sent to AniList as ids — AniList would read them as its own
// id (num - 1,000,000) and could return a DIFFERENT anime's data.

import {
  anilistAiringSchedule,
  anilistByMalId,
  anilistCharacters,
  anilistByStudio,
  anilistByTitle,
  anilistGenres,
  anilistPage,
  anilistPagePaged,
  anilistSearch,
  currentSeason,
  anilistGenreName,
} from "./anilist";
import {
  KITSU_OFFSET,
  kitsuById,
  kitsuFiltered,
  kitsuGenres,
  kitsuSearch,
  kitsuSearchPaged,
  kitsuSeasonNow,
  kitsuTop,
  kitsuUpcoming,
} from "./kitsu";
import { loadCachedAnime, rememberAnime, rememberAnimeList } from "./anime-cache";

export interface AnimeGenre {
  mal_id: number;
  name: string;
}

export interface Anime {
  mal_id: number;
  title: string;
  title_english?: string | null;
  title_japanese?: string | null;
  images: { jpg: { image_url: string; large_image_url?: string } };
  score?: number | null;
  scored_by?: number | null;
  rank?: number | null;
  popularity?: number | null;
  episodes?: number | null;
  status?: string | null;
  year?: number | null;
  season?: string | null;
  synopsis?: string | null;
  genres?: AnimeGenre[];
  themes?: AnimeGenre[];
  demographics?: AnimeGenre[];
  rating?: string | null;
  type?: string | null;
  duration?: string | null;
  studios?: { name: string }[];
  trailer?: { youtube_id?: string | null; url?: string | null } | null;
}

export interface AnimeVoiceActor {
  name: string;
  language?: string | null;
  image_url?: string | null;
}

export interface AnimeCharacter {
  name: string;
  image_url?: string | null;
  role: string; // Main | Supporting | Background
  voice_actors: AnimeVoiceActor[];
}

export interface AnimeEpisode {
  episode: number;
  title?: string | null;
  aired?: string | null;
  filler?: boolean;
  recap?: boolean;
}

export interface EpisodeResult {
  data: AnimeEpisode[];
  hasNextPage: boolean;
  lastPage: number;
  available: boolean; // false when neither source can list episode titles
}

const BASE = "https://api.jikan.moe/v4";

export const MOCK_ANIME: Anime[] = [
  {
    mal_id: 52991,
    title: "Sousou no Frieren",
    title_english: "Frieren: Beyond Journey's End",
    images: { jpg: { image_url: "https://cdn.myanimelist.net/images/anime/1015/138006.jpg" } },
    score: 9.29, rank: 1, episodes: 28, status: "Finished Airing", year: 2023,
    synopsis: "After the party of heroes defeated the Demon King, they restored peace to the land and returned to lives of solitude. Generations pass, and the elven mage Frieren comes face to face with humanity's mortality.",
    genres: [{ mal_id: 1, name: "Action" }, { mal_id: 2, name: "Adventure" }, { mal_id: 10, name: "Fantasy" }, { mal_id: 8, name: "Drama" }],
  },
  {
    mal_id: 40748,
    title: "Jujutsu Kaisen",
    images: { jpg: { image_url: "https://cdn.myanimelist.net/images/anime/1171/109222.jpg" } },
    score: 8.6, rank: 70, episodes: 24, status: "Finished Airing", year: 2020,
    synopsis: "A boy swallows a cursed talisman — the finger of a demon — and becomes host to a powerful curse. He joins a secret organisation of sorcerers to fight curses.",
    genres: [{ mal_id: 1, name: "Action" }, { mal_id: 10, name: "Fantasy" }, { mal_id: 37, name: "Supernatural" }],
  },
  {
    mal_id: 38000,
    title: "Kimetsu no Yaiba",
    title_english: "Demon Slayer",
    images: { jpg: { image_url: "https://cdn.myanimelist.net/images/anime/1286/99889.jpg" } },
    score: 8.7, rank: 50, episodes: 26, status: "Finished Airing", year: 2019,
    synopsis: "Tanjiro's family is slaughtered by demons and his sister Nezuko is turned into one. He joins the Demon Slayer Corps to find a cure and avenge his family.",
    genres: [{ mal_id: 1, name: "Action" }, { mal_id: 10, name: "Fantasy" }, { mal_id: 37, name: "Supernatural" }],
  },
  {
    mal_id: 16498,
    title: "Shingeki no Kyojin",
    title_english: "Attack on Titan",
    images: { jpg: { image_url: "https://cdn.myanimelist.net/images/anime/10/47347.jpg" } },
    score: 8.5, rank: 90, episodes: 25, status: "Finished Airing", year: 2013,
    synopsis: "Humanity lives behind walls to escape man-eating Titans. After his mother is killed, Eren Yeager vows to wipe out every Titan.",
    genres: [{ mal_id: 1, name: "Action" }, { mal_id: 8, name: "Drama" }, { mal_id: 10, name: "Fantasy" }],
  },
  {
    mal_id: 21,
    title: "One Piece",
    images: { jpg: { image_url: "https://cdn.myanimelist.net/images/anime/6/73245.jpg" } },
    score: 8.7, rank: 55, episodes: 1100, status: "Currently Airing", year: 1999,
    synopsis: "Monkey D. Luffy sails the Grand Line with his crew to find the legendary treasure One Piece and become King of the Pirates.",
    genres: [{ mal_id: 1, name: "Action" }, { mal_id: 2, name: "Adventure" }, { mal_id: 10, name: "Fantasy" }],
  },
  {
    mal_id: 44511,
    title: "Chainsaw Man",
    images: { jpg: { image_url: "https://cdn.myanimelist.net/images/anime/1806/126216.jpg" } },
    score: 8.5, rank: 95, episodes: 12, status: "Finished Airing", year: 2022,
    synopsis: "Denji, a devil hunter in debt, merges with his pet devil Pochita and becomes Chainsaw Man — and is recruited by the Public Safety Devil Hunters.",
    genres: [{ mal_id: 1, name: "Action" }, { mal_id: 10, name: "Fantasy" }, { mal_id: 37, name: "Supernatural" }],
  },
];

// 8-second timeout: without it a hanging Jikan request leaves the page stuck
// on "Loading..." forever and the mock fallback never triggers (reported 30 Nov).
const FETCH_TIMEOUT_MS = 8000;

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Jikan ${res.status}`);
  return res.json() as Promise<T>;
}

/** Source order for the direct getters. Server routes call the getters
 * with no options (Jikan first). The browser fallback in api-client.ts
 * passes { anilistFirst: true } — see the header comment. */
export interface SourceOptions {
  anilistFirst?: boolean;
}

/**
 * Race live sources in PARALLEL instead of one after another (1 Dec 2026).
 * The old sequential chain waited out Jikan's 8s timeout, then AniList's
 * 8s timeout, before Kitsu was even tried — first load took ~16-30s and
 * AJ reported "nothing working, takes so much time to load any section".
 * Here the attempts are launched staggered: the highest-priority source
 * starts at once, the next one starts after RACE_HEAD_START_MS unless
 * the first already answered, and a fast failure launches the next one
 * immediately. The first non-null answer wins; null only when every
 * attempt failed or answered "nothing". A dead source therefore never
 * blocks the rest: with Jikan and AniList dead and Kitsu answering in
 * ~1-2s, a list resolves in ~3-5s. In-flight attempts keep running in
 * the background (bounded by their own 8s timeouts) but their results
 * are ignored once a winner is picked.
 */
const RACE_HEAD_START_MS = 1200;

async function raceFirst<T>(
  attempts: Array<() => Promise<T | null>>,
  headStartMs = RACE_HEAD_START_MS,
): Promise<T | null> {
  if (!attempts.length) return null;
  return new Promise<T | null>((resolve) => {
    let done = false;
    let next = 0; // next attempt not yet launched
    let inFlight = 0;

    const finish = (value: T | null) => {
      if (!done) {
        done = true;
        resolve(value);
      }
    };

    const launch = () => {
      if (done || next >= attempts.length) return;
      const fn = attempts[next++];
      inFlight++;
      fn().then(
        (value) => {
          inFlight--;
          if (value !== null) finish(value);
          else if (inFlight === 0 && next >= attempts.length) finish(null);
          else if (!done) launch(); // answered "nothing" — try the next source now
        },
        () => {
          inFlight--;
          if (inFlight === 0 && next >= attempts.length) finish(null);
          else if (!done) launch(); // failed fast — try the next source now
        },
      );
      // Stagger: start the next attempt after the head start even if the
      // current one is still pending, so a slow source never blocks the rest.
      if (next < attempts.length) {
        setTimeout(() => {
          if (!done && inFlight > 0) launch();
        }, headStartMs);
      }
    };

    launch();
  });
}

/**
 * Try the live sources RACING in parallel, with the preference order
 * kept as launch priority (higher-priority sources get a short head
 * start); fall back to the mock only when all fail. Each attempt is a
 * thunk returning null on "no answer", so a later source is only
 * waited on while the earlier ones have not answered. Server order is
 * Jikan -> AniList -> Kitsu; browser order (anilistFirst) is AniList ->
 * Kitsu -> Jikan, because Kitsu is the reliable one when AniList is
 * also blocked, while Jikan from a browser is slow.
 */
async function withSources<T>(
  jikan: () => Promise<T>,
  anilist: () => Promise<T>,
  mock: () => T,
  anilistFirst = false,
  kitsu?: () => Promise<T>,
): Promise<T> {
  const ordered = anilistFirst
    ? [anilist, ...(kitsu ? [kitsu] : []), jikan]
    : [jikan, anilist, ...(kitsu ? [kitsu] : [])];
  const won = await raceFirst(
    ordered.map(
      (fn) =>
        async (): Promise<T | null> => {
          try {
            return await fn();
          } catch {
            return null;
          }
        },
    ),
  );
  return won ?? mock();
}

export async function getTopAnime(
  limit = 24,
  opts?: SourceOptions,
): Promise<{ data: Anime[]; fromMock: boolean }> {
  return withSources<{ data: Anime[]; fromMock: boolean }>(
    async () => {
      const json = await fetchJson<{ data: Anime[] }>(`${BASE}/top/anime?limit=${limit}`);
      const data = json.data ?? [];
      rememberAnimeList(data);
      return { data, fromMock: false };
    },
    async () => ({ data: await anilistPage(limit, { sort: ["SCORE_DESC"] }), fromMock: false }),
    () => ({ data: MOCK_ANIME, fromMock: true }),
    opts?.anilistFirst,
    async () => ({ data: await kitsuTop(limit), fromMock: false }),
  );
}

export async function getSeasonNow(
  limit = 12,
  opts?: SourceOptions,
): Promise<{ data: Anime[]; fromMock: boolean }> {
  return withSources<{ data: Anime[]; fromMock: boolean }>(
    async () => {
      const json = await fetchJson<{ data: Anime[] }>(`${BASE}/seasons/now?limit=${limit}`);
      const data = json.data ?? [];
      rememberAnimeList(data);
      return { data, fromMock: false };
    },
    async () => {
      const { season, seasonYear } = currentSeason();
      return { data: await anilistPage(limit, { sort: ["POPULARITY_DESC"], season, seasonYear }), fromMock: false };
    },
    () => ({ data: MOCK_ANIME, fromMock: true }),
    opts?.anilistFirst,
    async () => ({ data: await kitsuSeasonNow(limit), fromMock: false }),
  );
}

export async function getTopFiltered(
  params: {
    filter?: string;
    type?: string;
    limit?: number;
  },
  opts?: SourceOptions,
): Promise<{ data: Anime[]; fromMock: boolean }> {
  // Shared helper for Phase 1 homepage rows: top/filtered lists from Jikan,
  // same 8s timeout + AniList fallback + mock fallback as the other getters.
  return withSources<{ data: Anime[]; fromMock: boolean }>(
    async () => {
      const q = new URLSearchParams({ limit: String(params.limit ?? 12) });
      if (params.filter) q.set("filter", params.filter);
      if (params.type) q.set("type", params.type);
      const json = await fetchJson<{ data: Anime[] }>(`${BASE}/top/anime?${q}`);
      const data = json.data ?? [];
      rememberAnimeList(data);
      return { data, fromMock: false };
    },
    async () => {
      // Map Jikan's filter/type to AniList: airing -> RELEASING,
      // upcoming -> NOT_YET_RELEASED, movie -> format MOVIE.
      const anilistOpts: Parameters<typeof anilistPage>[1] = { sort: ["POPULARITY_DESC"] };
      if (params.filter === "airing") anilistOpts.status = "RELEASING";
      if (params.filter === "upcoming") anilistOpts.status = "NOT_YET_RELEASED";
      if (params.filter === "bypopularity" || params.filter === "favorite") anilistOpts.sort = ["POPULARITY_DESC"];
      if (params.type === "movie") anilistOpts.format = "MOVIE";
      return { data: await anilistPage(params.limit ?? 12, anilistOpts), fromMock: false };
    },
    () => {
      const pool = params.type === "movie"
        ? MOCK_ANIME.filter((a) => a.type === "Movie")
        : MOCK_ANIME;
      return { data: pool.length ? pool : MOCK_ANIME, fromMock: true };
    },
    opts?.anilistFirst,
    async () => ({ data: await kitsuFiltered(params), fromMock: false }),
  );
}

export async function getUpcoming(
  limit = 12,
  opts?: SourceOptions,
): Promise<{ data: Anime[]; fromMock: boolean }> {
  return withSources<{ data: Anime[]; fromMock: boolean }>(
    async () => {
      const json = await fetchJson<{ data: Anime[] }>(`${BASE}/seasons/upcoming?limit=${limit}`);
      const data = json.data ?? [];
      rememberAnimeList(data);
      return { data, fromMock: false };
    },
    async () => ({ data: await anilistPage(limit, { sort: ["POPULARITY_DESC"], status: "NOT_YET_RELEASED" }), fromMock: false }),
    () => ({ data: MOCK_ANIME, fromMock: true }),
    opts?.anilistFirst,
    async () => ({ data: await kitsuUpcoming(limit), fromMock: false }),
  );
}

export async function searchAnime(
  query: string,
  genreId?: number,
  opts?: SourceOptions,
): Promise<{ data: Anime[]; fromMock: boolean }> {
  const r = await searchAnimePaged(
    { q: query, genreIds: genreId ? [genreId] : undefined },
    1,
    24,
    opts,
  );
  return { data: r.data, fromMock: r.fromMock };
}

/** Autocomplete suggestions for Explore search: top few matches by title.
 * Jikan first, AniList fallback, mock last — same order as the main search
 * (AniList first when opts.anilistFirst, i.e. the browser fallback).
 * fromMock is true only when the mock list was used, so the Supabase cache
 * (src/lib/supabase-cache.ts) only stores real results. */
export async function searchAnimeSuggestions(
  query: string,
  opts?: SourceOptions,
): Promise<{ data: Anime[]; fromMock: boolean }> {
  const q = query.trim();
  if (q.length < 2) return { data: [], fromMock: false };
  return withSources<{ data: Anime[]; fromMock: boolean }>(
    async () => {
      const params = new URLSearchParams({ limit: "6", order_by: "score", sort: "desc", q });
      const json = await fetchJson<{ data: Anime[] }>(`${BASE}/anime?${params}`);
      const data = json.data ?? [];
      rememberAnimeList(data);
      return { data, fromMock: false };
    },
    async () => ({ data: await anilistSearch(q, undefined, 6), fromMock: false }),
    () => {
      const lower = q.toLowerCase();
      return {
        data: MOCK_ANIME.filter(
          (a) =>
            a.title.toLowerCase().includes(lower) ||
            (a.title_english ?? "").toLowerCase().includes(lower),
        ).slice(0, 6),
        fromMock: true,
      };
    },
    opts?.anilistFirst,
    async () => ({ data: await kitsuSearch(q, 6), fromMock: false }),
  );
}

// --- Explore (Phase 2, Step 1): paginated, fully filtered search ---

export interface ExploreFilters {
  q?: string;
  genreIds?: number[];
  year?: number;
  season?: string; // winter | spring | summer | fall
  type?: string; // TV | Movie | OVA | ONA | Special
  status?: string; // Airing | Finished | Upcoming
  minScore?: number; // 0–10
  sort?: string; // score | popularity | newest | title
  studio?: string;
}

export interface ExploreResult {
  data: Anime[];
  fromMock: boolean;
  hasNextPage: boolean;
  total: number | null;
}

const SEASON_MONTHS: Record<string, [number, number, number, number]> = {
  winter: [1, 1, 3, 31],
  spring: [4, 1, 6, 30],
  summer: [7, 1, 9, 30],
  fall: [10, 1, 12, 31],
};

function fuzzyDate(year: number, month: number, day: number): number {
  return year * 10000 + month * 100 + day;
}

function seasonDateRange(season: string, year: number): { start: string; end: string } {
  const [sm, sd, em, ed] = SEASON_MONTHS[season] ?? SEASON_MONTHS.winter;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    start: `${year}-${pad(sm)}-${pad(sd)}`,
    end: `${year}-${pad(em)}-${pad(ed)}`,
  };
}

function sortForJikan(sort?: string): { order_by: string; sort: string } {
  switch (sort) {
    case "popularity":
      return { order_by: "members", sort: "desc" };
    case "newest":
      return { order_by: "start_date", sort: "desc" };
    case "title":
      return { order_by: "title", sort: "asc" };
    default:
      return { order_by: "score", sort: "desc" };
  }
}

function sortForAniList(sort?: string): string[] {
  switch (sort) {
    case "popularity":
      return ["POPULARITY_DESC"];
    case "newest":
      return ["START_DATE_DESC"];
    case "title":
      return ["TITLE_ROMAJI"];
    default:
      return ["SCORE_DESC"];
  }
}

function statusForJikan(status?: string): string | undefined {
  if (status === "Airing") return "airing";
  if (status === "Finished") return "complete";
  if (status === "Upcoming") return "upcoming";
  return undefined;
}

function statusForAniList(status?: string): string | undefined {
  if (status === "Airing") return "RELEASING";
  if (status === "Finished") return "FINISHED";
  if (status === "Upcoming") return "NOT_YET_RELEASED";
  return undefined;
}

function typeForAniList(type?: string): string | undefined {
  if (!type) return undefined;
  const map: Record<string, string> = {
    TV: "TV",
    Movie: "MOVIE",
    OVA: "OVA",
    ONA: "ONA",
    Special: "SPECIAL",
  };
  return map[type];
}

export async function searchAnimePaged(
  filters: ExploreFilters,
  page = 1,
  limit = 24,
  opts?: SourceOptions,
): Promise<ExploreResult> {
  const q = (filters.q ?? "").trim();
  const studio = (filters.studio ?? "").trim();

  // Studio: neither Jikan (producers are ids, not names) nor the Page
  // media list accepts a studio name, so this filter is AniList-only,
  // through the Studio type's media connection. Honest note is shown
  // in the Explore UI next to the studio field.
  if (studio) {
    try {
      const r = await anilistByStudio(studio, limit, page);
      if (r) return { data: r.data, fromMock: false, hasNextPage: r.hasNextPage, total: r.total };
    } catch {
      // Fall through to the mock below.
    }
    return { data: [], fromMock: true, hasNextPage: false, total: 0 };
  }

  // The two live sources as thunks, so the browser fallback
  // ({ anilistFirst: true }) can try AniList first without waiting out
  // Jikan's 8s timeout; the server keeps Jikan first (default).
  const tryJikan = async (): Promise<ExploreResult> => {
    const params = new URLSearchParams({ limit: String(limit), page: String(page) });
    if (q) params.set("q", q);
    if (filters.genreIds?.length) params.set("genres", filters.genreIds.join(","));
    if (filters.type) params.set("type", filters.type.toLowerCase());
    const js = statusForJikan(filters.status);
    if (js) params.set("status", js);
    const { order_by, sort } = sortForJikan(filters.sort);
    params.set("order_by", order_by);
    params.set("sort", sort);
    if (filters.minScore != null && filters.minScore > 0) params.set("min_score", String(filters.minScore));
    if (filters.season) {
      const year = filters.year ?? new Date().getFullYear();
      const range = seasonDateRange(filters.season, year);
      params.set("start_date", range.start);
      params.set("end_date", range.end);
    } else if (filters.year) {
      params.set("start_date", `${filters.year}-01-01`);
      params.set("end_date", `${filters.year}-12-31`);
    }
    const json = await fetchJson<{
      data: Anime[];
      pagination?: { has_next_page?: boolean };
    }>(`${BASE}/anime?${params}`);
    const data = json.data ?? [];
    rememberAnimeList(data);
    return {
      data,
      fromMock: false,
      hasNextPage: json.pagination?.has_next_page ?? data.length >= limit,
      total: null,
    };
  };

  const tryAniList = async (): Promise<ExploreResult> => {
    const genreNames = (filters.genreIds ?? [])
      .map((id) => anilistGenreName(id))
      .filter((n): n is string => Boolean(n));
    let startGreater: number | undefined;
    let startLesser: number | undefined;
    if (filters.season) {
      const year = filters.year ?? new Date().getFullYear();
      const [sm, sd, em, ed] = SEASON_MONTHS[filters.season] ?? SEASON_MONTHS.winter;
      startGreater = fuzzyDate(year, sm, sd);
      startLesser = fuzzyDate(year, em, ed);
    } else if (filters.year) {
      startGreater = fuzzyDate(filters.year, 1, 1);
      startLesser = fuzzyDate(filters.year, 12, 31);
    }
    const r = await anilistPagePaged(limit, page, {
      sort: sortForAniList(filters.sort),
      status: statusForAniList(filters.status),
      format: typeForAniList(filters.type),
      season: filters.season ? filters.season.toUpperCase() : undefined,
      seasonYear: filters.season ? (filters.year ?? new Date().getFullYear()) : undefined,
      search: q || undefined,
      genres: genreNames.length ? genreNames : undefined,
      minScore: filters.minScore,
      startDateGreater: startGreater,
      startDateLesser: startLesser,
    });
    return { data: r.data, fromMock: false, hasNextPage: r.hasNextPage, total: r.total };
  };

  const tryKitsu = async (): Promise<ExploreResult> => {
    // Genre filtering is not attempted on Kitsu — its genre data is too
    // sparse to filter on reliably, so a genre-filtered search skips
    // Kitsu entirely (falls through to the mock below).
    if (filters.genreIds?.length) throw new Error("Kitsu cannot filter by genre");
    const r = await kitsuSearchPaged(
      {
        q: q || undefined,
        year: filters.year,
        season: filters.season,
        type: filters.type,
        status: filters.status,
        minScore: filters.minScore,
        sort: filters.sort,
      },
      page,
      limit,
    );
    return { data: r.data, fromMock: false, hasNextPage: r.hasNextPage, total: r.total };
  };

  const attempts = opts?.anilistFirst
    ? [tryAniList, tryKitsu, tryJikan]
    : [tryJikan, tryAniList, tryKitsu];
  // Race the sources in parallel (preference order = launch priority):
  // a dead source must not cost its full 8s timeout before the next one
  // is even tried — see raceFirst in this file.
  const raced = await raceFirst(
    attempts.map(
      (fn) =>
        async (): Promise<ExploreResult | null> => {
          try {
            return await fn();
          } catch {
            return null;
          }
        },
    ),
  );
  if (raced) return raced;

  // Mock fallback: filter the 6 built-in anime client-side and paginate.
  {
    const lower = q.toLowerCase();
    let pool = MOCK_ANIME.filter((a) => {
      if (q && !a.title.toLowerCase().includes(lower) && !(a.title_english ?? "").toLowerCase().includes(lower)) return false;
      if (filters.genreIds?.length && !(a.genres ?? []).some((g) => filters.genreIds!.includes(g.mal_id))) return false;
      if (filters.year && a.year !== filters.year) return false;
      if (filters.type && a.type !== filters.type) return false;
      if (filters.status && a.status !== filters.status) return false;
      if (filters.minScore != null && (a.score ?? 0) < filters.minScore) return false;
      return true;
    });
    if (filters.sort === "title") pool = [...pool].sort((a, b) => (a.title_english ?? a.title).localeCompare(b.title_english ?? b.title));
    else if (filters.sort === "newest") pool = [...pool].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    else if (filters.sort === "popularity") pool = [...pool].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
    else pool = [...pool].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    const start = (page - 1) * limit;
    return {
      data: pool.slice(start, start + limit),
      fromMock: true,
      hasNextPage: start + limit < pool.length,
      total: pool.length,
    };
  }
}

export async function getAnimeById(
  id: string,
  opts?: SourceOptions,
): Promise<{ data: Anime | null; fromMock: boolean }> {
  // Sources race in parallel, preference order = launch priority:
  // Jikan -> AniList by id -> Kitsu by id (Kitsu ids only) -> session
  // cache of a card the user already saw -> AniList by that cached
  // title -> mock. The browser fallback ({ anilistFirst: true }) swaps
  // the first two: AniList -> Kitsu -> Jikan. Kitsu synthetic ids
  // (2,000,000+) go to Kitsu ONLY: sending one to AniList would make it
  // query its own id (num - 1,000,000) and could return a DIFFERENT
  // anime's data, and Jikan would just 404 on it. The cache step is
  // what fixes the reported bug: an AniList-only card (synthetic id,
  // e.g. an unreleased anime with no MAL entry) whose by-id lookup
  // fails must not fall through to the mock list, which has no
  // synthetic id and would return null = "Anime not found".
  // Each live source returns null when it has no answer, so the next
  // source is tried; a real answer short-circuits.
  const num = Number(id);
  const isKitsuId = Number.isFinite(num) && num >= KITSU_OFFSET;
  const tryKitsu = async (): Promise<Anime | null> => {
    try {
      return await kitsuById(id);
    } catch {
      return null;
    }
  };
  const tryJikan = async (): Promise<Anime | null> => {
    try {
      const json = await fetchJson<{ data: Anime }>(`${BASE}/anime/${id}`);
      const data = json.data ?? null;
      if (data) {
        // Jikan returns trailer.youtube_id (official YouTube trailer).
        // Keep it on the Anime object so the detail page can embed it.
        data.trailer = data.trailer?.youtube_id
          ? { youtube_id: data.trailer.youtube_id, url: data.trailer.url ?? `https://www.youtube.com/watch?v=${data.trailer.youtube_id}` }
          : null;
      }
      rememberAnime(data);
      return data;
    } catch {
      return null;
    }
  };
  const tryAnilist = async (): Promise<Anime | null> => {
    try {
      // AniList ids differ from MAL ids: anilistByMalId queries by idMal,
      // and reverses synthetic ids (1_000_000 + AniList id) back to AniList.
      return (await anilistByMalId(id)) ?? null;
    } catch {
      return null;
    }
  };
  const attempts = isKitsuId
    ? [tryKitsu]
    : opts?.anilistFirst
      ? [tryAnilist, tryJikan]
      : [tryJikan, tryAnilist];
  // Race in parallel (preference order = launch priority): each attempt
  // returns null on "no answer", so the first real anime wins and a dead
  // source never costs its full 8s timeout before the next one is tried.
  const raced = await raceFirst(attempts);
  if (raced) return { data: raced, fromMock: false };
  const cached = loadCachedAnime(id);
  if (cached) {
    // The card the user just tapped: try to refresh it by title, but
    // the cached card itself is the safe fallback — never "not found".
    const title = cached.title ?? cached.title_english ?? null;
    if (title) {
      try {
        const byTitle = await anilistByTitle(title);
        if (byTitle) return { data: byTitle, fromMock: false };
      } catch {
        // Fall through to the cached card below.
      }
    }
    return { data: cached, fromMock: false };
  }
  const found = MOCK_ANIME.find((a) => String(a.mal_id) === id) ?? null;
  return { data: found, fromMock: true };
}


// --- Detail page, Phase 2 Step 2: characters, episodes, trailer ---
// Trailer lives on Anime.trailer (Jikan trailer.youtube_id, or AniList
// trailer.site === "youtube" via mapAniListMedia in anilist.ts).

export async function getAnimeCharacters(
  id: string,
  opts?: SourceOptions,
): Promise<{ data: AnimeCharacter[]; available: boolean }> {
  // Kitsu ids (2,000,000+) have no character data anywhere here: Kitsu
  // has no characters endpoint, and AniList would read the id as its
  // own (num - 1,000,000) and could return a DIFFERENT anime's cast.
  // Return unavailable immediately instead of guessing.
  const num = Number(id);
  if (Number.isFinite(num) && num >= KITSU_OFFSET) {
    return { data: [], available: false };
  }
  // Jikan first: /anime/{id}/characters, with voice actors + language.
  // The browser fallback ({ anilistFirst: true }) tries AniList first.
  return withSources<{ data: AnimeCharacter[]; available: boolean }>(
    async () => {
      const json = await fetchJson<{
        data: {
          character: { name: string; images?: { jpg?: { image_url?: string } } };
          role?: string | null;
          voice_actors?: { person?: { name?: string; images?: { jpg?: { image_url?: string } } }; language?: string | null }[];
        }[];
      }>(`${BASE}/anime/${id}/characters`);
      const data: AnimeCharacter[] = (json.data ?? [])
        .filter((c) => c?.character?.name)
        .map((c) => {
          const seen = new Set<string>();
          const voice_actors: AnimeVoiceActor[] = [];
          for (const va of c.voice_actors ?? []) {
            const name = va?.person?.name;
            if (!name) continue;
            const key = `${name}|${va.language ?? ""}`;
            if (seen.has(key)) continue;
            seen.add(key);
            voice_actors.push({
              name,
              language: va.language ?? null,
              image_url: va.person?.images?.jpg?.image_url ?? null,
            });
          }
          // Japanese first, then English, then the rest.
          const langRank = (l?: string | null) =>
            l === "Japanese" ? 0 : l === "English" ? 1 : 2;
          voice_actors.sort((a, b) => langRank(a.language) - langRank(b.language));
          return {
            name: c.character.name,
            image_url: c.character.images?.jpg?.image_url ?? null,
            role: c.role ?? "Supporting",
            voice_actors: voice_actors.slice(0, 3),
          };
        });
      return { data, available: true };
    },
    async () => {
      // AniList fallback: characters + voice actors (no language there).
      const data = await anilistCharacters(id);
      return { data, available: data.length > 0 };
    },
    () => ({ data: [], available: false }),
    opts?.anilistFirst,
  );
}

const EPISODE_PAGE_SIZE = 100; // same page size Jikan uses

/**
 * Plain numbered episode list from a known total count — Episode 1..N,
 * no invented titles or air dates. The detail/watch pages render
 * `Episode N` for title-less entries.
 */
function synthesiseEpisodes(total: number, page: number): EpisodeResult {
  const start = (page - 1) * EPISODE_PAGE_SIZE + 1;
  const end = Math.min(total, page * EPISODE_PAGE_SIZE);
  const data: AnimeEpisode[] = [];
  for (let ep = start; ep <= end; ep++) {
    data.push({ episode: ep, title: null, aired: null });
  }
  return {
    data,
    hasNextPage: end < total,
    lastPage: Math.max(1, Math.ceil(total / EPISODE_PAGE_SIZE)),
    available: true,
  };
}

/** A usable total episode count, or null when it is not known. */
function usableTotal(total: number | null | undefined): number | null {
  return total != null && Number.isFinite(total) && total > 0 ? total : null;
}

export async function getAnimeEpisodes(
  id: string,
  page = 1,
): Promise<EpisodeResult> {
  // Jikan only for episode TITLES: AniList has no per-episode titles.
  // Kitsu ids (2,000,000+) are different: Kitsu has no episode titles
  // either, but it DOES give the episode count — so synthesise a plain
  // numbered list instead of a dead "unavailable" note, so the Episodes
  // section and the watch page have tappable episodes.
  const num = Number(id);
  if (Number.isFinite(num) && num >= KITSU_OFFSET) {
    const anime = await kitsuById(id).catch(() => null);
    const total = usableTotal(anime?.episodes);
    if (total == null) {
      return { data: [], hasNextPage: false, lastPage: page, available: false };
    }
    return synthesiseEpisodes(total, page);
  }
  try {
    const json = await fetchJson<{
      data: {
        mal_id?: number;
        title?: string | null;
        title_romanji?: string | null;
        aired?: string | null;
        filler?: boolean;
        recap?: boolean;
      }[];
      pagination?: { last_visible_page?: number; has_next_page?: boolean };
    }>(`${BASE}/anime/${id}/episodes?page=${page}`);
    const data: AnimeEpisode[] = (json.data ?? []).map((e, i) => ({
      episode: e.mal_id ?? (page - 1) * 100 + i + 1,
      title: e.title_romanji ?? e.title ?? null,
      aired: e.aired ?? null,
      filler: Boolean(e.filler),
      recap: Boolean(e.recap),
    }));
    return {
      data,
      hasNextPage: json.pagination?.has_next_page ?? false,
      lastPage: json.pagination?.last_visible_page ?? page,
      available: true,
    };
  } catch {
    // Jikan failed: fall back to the anime's own known total episode
    // count before giving up — a numbered list with no titles is honest
    // and tappable, a dead "unavailable" note is not. Fast sources first
    // (the card just tapped, the built-in mock — the same count the card
    // already shows), then the live detail lookup capped at 4s so a
    // hanging upstream cannot stall the page. Only when the count is
    // genuinely unknown (still airing, no count anywhere) do we return
    // unavailable.
    const cached = usableTotal(loadCachedAnime(id)?.episodes);
    if (cached != null) return synthesiseEpisodes(cached, page);
    const mocked = usableTotal(MOCK_ANIME.find((a) => String(a.mal_id) === id)?.episodes);
    if (mocked != null) return synthesiseEpisodes(mocked, page);
    const detail = await Promise.race([
      getAnimeById(id).catch(() => ({ data: null as Anime | null })),
      new Promise<{ data: null }>((resolve) =>
        setTimeout(() => resolve({ data: null }), 4000),
      ),
    ]);
    const total = usableTotal(detail.data?.episodes);
    if (total == null) {
      return { data: [], hasNextPage: false, lastPage: page, available: false };
    }
    return synthesiseEpisodes(total, page);
  }
}

// --- Airing schedule, Phase 3 ---
// AniList first (exact airing timestamps -> real countdowns), Jikan
// /schedules fallback (broadcast weekday + JST time -> next occurrence),
// and no fake data last: if both fail, available is false and the page
// says so instead of inventing air times.

export interface ScheduleEntry {
  mal_id: number;
  title: string;
  title_english?: string | null;
  image_url: string;
  episode?: number | null;
  airingAt: number; // unix seconds (UTC)
  score?: number | null;
  status?: string | null;
}

export interface ScheduleResult {
  data: ScheduleEntry[];
  available: boolean; // false when neither source could give real times
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Next occurrence of a JST weekday + "HH:MM" broadcast time, as unix seconds. */
function nextJstBroadcast(dayName: string, time: string): number | null {
  const targetDay = WEEKDAYS.indexOf((dayName ?? "").toLowerCase());
  if (targetDay < 0) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(time ?? "");
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  // JST is UTC+9, no daylight saving. Build the candidate in JST, then
  // convert to UTC by subtracting 9h.
  const nowUtc = Date.now();
  const nowJst = new Date(nowUtc + 9 * 3600_000);
  const cand = new Date(
    Date.UTC(nowJst.getUTCFullYear(), nowJst.getUTCMonth(), nowJst.getUTCDate(), hh, mm) - 9 * 3600_000,
  );
  let deltaDays = (targetDay - nowJst.getUTCDay() + 7) % 7;
  if (deltaDays === 0 && cand.getTime() <= nowUtc) deltaDays = 7;
  return Math.floor((cand.getTime() + deltaDays * 86400_000) / 1000);
}

export async function getAiringSchedule(days = 7): Promise<ScheduleResult> {
  const nowSec = Math.floor(Date.now() / 1000);
  const toSec = nowSec + days * 86400;
  const tryAnilist = async (): Promise<ScheduleResult | null> => {
    try {
      const entries = await anilistAiringSchedule(nowSec - 3600, toSec, 50);
      if (!entries.length) return null;
      return {
        data: entries.sort((a, b) => a.airingAt - b.airingAt),
        available: true,
      };
    } catch {
      return null;
    }
  };
  // Jikan fallback: /schedules lists this week's broadcasts per weekday.
  // All seven weekday calls run in parallel (one slow upstream must not
  // cost 7 x 8s of timeouts); one weekday failing never kills the rest.
  const tryJikan = async (): Promise<ScheduleResult | null> => {
    try {
      const seen = new Map<number, ScheduleEntry>();
      const perDay = await Promise.all(
        WEEKDAYS.map(async (day) => {
          try {
            const json = await fetchJson<{
              data: (Anime & {
                broadcast?: { day?: string | null; time?: string | null; timezone?: string | null };
              })[];
            }>(`${BASE}/schedules?filter=${day}&sfw=true&limit=25`);
            return json.data ?? [];
          } catch {
            return [];
          }
        }),
      );
      for (const [i, list] of perDay.entries()) {
        const day = WEEKDAYS[i];
        for (const a of list) {
          const at = nextJstBroadcast(a.broadcast?.day ?? day, a.broadcast?.time ?? "");
          if (at == null || at > toSec) continue;
          if (seen.has(a.mal_id)) continue;
          seen.set(a.mal_id, {
            mal_id: a.mal_id,
            title: a.title,
            title_english: a.title_english,
            image_url: a.images.jpg.image_url,
            episode: null,
            airingAt: at,
            score: a.score,
            status: a.status,
          });
        }
      }
      const data = [...seen.values()].sort((a, b) => a.airingAt - b.airingAt);
      return data.length ? { data, available: true } : null;
    } catch {
      return null;
    }
  };
  // Race in parallel (AniList first): a dead AniList must not cost its
  // full 8s timeout before Jikan is even tried — see raceFirst.
  const won = await raceFirst([tryAnilist, tryJikan]);
  return won ?? { data: [], available: false };
}

export async function getGenres(
  opts?: SourceOptions,
): Promise<{ data: AnimeGenre[]; fromMock: boolean }> {
  return withSources<{ data: AnimeGenre[]; fromMock: boolean }>(
    async () => {
      const json = await fetchJson<{ data: AnimeGenre[] }>(`${BASE}/genres/anime?filter=genres`);
      return { data: json.data ?? [], fromMock: false };
    },
    async () => ({ data: await anilistGenres(), fromMock: false }),
    () => {
      // Mock-derived genres: only the genres of the 6 built-in anime.
      // fromMock is true so the Supabase cache never stores this short
      // list as if it were the real genre list.
      const seen = new Map<number, string>();
      for (const a of MOCK_ANIME) for (const g of a.genres ?? []) seen.set(g.mal_id, g.name);
      return {
        data: [...seen.entries()].map(([mal_id, name]) => ({ mal_id, name })),
        fromMock: true,
      };
    },
    opts?.anilistFirst,
    async () => ({ data: await kitsuGenres(), fromMock: false }),
  );
}
