// Kitsu (https://kitsu.io/api/edge) — free, public, no key, CORS-enabled JSON:API.
// THIRD live source (1 Dec 2026): Jikan and AniList are intermittently
// unreachable from BOTH the Vercel server and real user browsers in India
// (all five homepage lists returned mock at 01:08 on 1 Dec, after working
// at 00:07), but Kitsu answers from this VM and from browsers — it is the
// reliable one when the other two are blocked. No video, no scraping:
// metadata and posters only, same as Jikan/AniList.
// Kitsu ids are their own namespace: synthetic mal_id = 2,000,000 +
// Kitsu id (AniList already uses 1,000,000 +, real MAL ids are below
// that, so there is no collision). getAnimeById in jikan.ts reverses
// 2,000,000+ ids back to Kitsu ids, and never sends them to AniList
// (which would otherwise read them as AniList id = num - 1,000,000 and
// could return a DIFFERENT anime's data).
// Kitsu genre data is sparse (many anime have no genres attached in
// Kitsu at all), so genres come from ?include=genres where present and
// are otherwise left empty — never invented. Kitsu has no season filter
// (filter[season] + filter[seasonYear] returns nothing), no per-episode
// titles and no character data, so season/year filtering is done
// client-side here, and episodes/characters keep their existing sources.

import type { Anime, AnimeGenre } from "./jikan";
import { anilistGenreId } from "./anilist";
import { rememberAnimeList } from "./anime-cache";

const BASE = "https://kitsu.io/api/edge";
const FETCH_TIMEOUT_MS = 8000;

// Real MAL ids are well under 1,000,000; AniList synthetic ids live at
// 1,000,000+; Kitsu synthetic ids live at 2,000,000+.
export const KITSU_OFFSET = 2_000_000;

interface KitsuPosterImage {
  tiny?: string | null;
  small?: string | null;
  medium?: string | null;
  large?: string | null;
  original?: string | null;
}

interface KitsuAnimeAttributes {
  canonicalTitle?: string | null;
  titles?: { en?: string | null; en_jp?: string | null; ja_jp?: string | null } | null;
  synopsis?: string | null;
  posterImage?: KitsuPosterImage | null;
  averageRating?: string | number | null;
  episodeCount?: number | null;
  episodeLength?: number | null;
  startDate?: string | null;
  status?: string | null;
  showType?: string | null;
  subtype?: string | null;
  userCount?: number | null;
  ratingRank?: number | null;
  youtubeVideoId?: string | null;
}

interface KitsuAnimeResource {
  id: string;
  attributes?: KitsuAnimeAttributes | null;
  relationships?: {
    genres?: { data?: { id: string; type: string }[] | null } | null;
  } | null;
}

interface KitsuIncludedGenre {
  type: string;
  id: string;
  attributes?: { name?: string | null } | null;
}

interface KitsuListResponse {
  data?: KitsuAnimeResource[] | null;
  included?: KitsuIncludedGenre[] | null;
  meta?: { count?: number | null } | null;
  links?: { next?: string | null } | null;
}

const STATUS_MAP: Record<string, string> = {
  current: "Currently Airing",
  finished: "Finished Airing",
  upcoming: "Not yet aired",
  tba: "Not yet aired",
  unreleased: "Not yet aired",
};

const TYPE_MAP: Record<string, string> = {
  tv: "TV",
  movie: "Movie",
  special: "Special",
  ova: "OVA",
  ona: "ONA",
  music: "Music",
};

/** Season derived from a start date (Kitsu has no working season filter). */
function seasonFromDate(startDate?: string | null): string | null {
  if (!startDate) return null;
  const month = Number(startDate.slice(5, 7));
  if (!Number.isFinite(month) || month < 1 || month > 12) return null;
  if (month <= 3) return "winter";
  if (month <= 6) return "spring";
  if (month <= 9) return "summer";
  return "fall";
}

async function fetchKitsu<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Accept: "application/vnd.api+json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Kitsu ${res.status}`);
  return res.json() as Promise<T>;
}

/** Genre id -> name, from the ?include=genres block of a list response. */
function includedGenreNames(json: KitsuListResponse): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of json.included ?? []) {
    if (item?.type === "genres" && item.attributes?.name) {
      map.set(item.id, item.attributes.name);
    }
  }
  return map;
}

export function mapKitsuAnime(
  r: KitsuAnimeResource,
  genreNames?: Map<string, string>,
): Anime {
  const a = r.attributes ?? {};
  const rating = a.averageRating != null ? Number(a.averageRating) : NaN;
  const year = a.startDate ? Number(a.startDate.slice(0, 4)) : NaN;
  const poster = a.posterImage?.large ?? a.posterImage?.original ?? "";
  // Genres only where Kitsu actually has them (often none) — never invented.
  const genres: AnimeGenre[] = [];
  for (const g of r.relationships?.genres?.data ?? []) {
    const name = genreNames?.get(g.id);
    if (name) genres.push({ mal_id: anilistGenreId(name), name });
  }
  const typeKey = (a.subtype ?? a.showType ?? "").toLowerCase();
  return {
    mal_id: KITSU_OFFSET + Number(r.id),
    title: a.canonicalTitle ?? a.titles?.en_jp ?? a.titles?.en ?? "Unknown",
    title_english: a.titles?.en ?? null,
    title_japanese: a.titles?.ja_jp ?? null,
    images: {
      jpg: {
        image_url: poster,
        large_image_url: a.posterImage?.original ?? poster,
      },
    },
    score: Number.isFinite(rating) ? rating / 10 : null,
    popularity: a.userCount ?? null,
    rank: a.ratingRank ?? null,
    episodes: a.episodeCount ?? null,
    status: a.status ? (STATUS_MAP[a.status] ?? a.status) : null,
    year: Number.isFinite(year) ? year : null,
    season: seasonFromDate(a.startDate),
    synopsis: a.synopsis ?? null,
    genres: genres.length ? genres : undefined,
    type: TYPE_MAP[typeKey] ?? null,
    duration: a.episodeLength ? `${a.episodeLength} min per ep` : null,
    trailer: a.youtubeVideoId
      ? {
          youtube_id: a.youtubeVideoId,
          url: `https://www.youtube.com/watch?v=${a.youtubeVideoId}`,
        }
      : null,
  };
}

/**
 * Map a list response, dropping items with no poster (a card cannot
 * render without one, and the cache-seed route rejects empty image
 * urls, which would poison a whole batch). Throws when nothing usable
 * remains, so the caller falls through to the next source / mock.
 */
function mapKitsuList(json: KitsuListResponse): Anime[] {
  const names = includedGenreNames(json);
  const mapped = (json.data ?? [])
    .map((r) => mapKitsuAnime(r, names))
    .filter((a) => a.images.jpg.image_url);
  if (!mapped.length) throw new Error("Kitsu returned no usable anime");
  rememberAnimeList(mapped);
  return mapped;
}

function kitsuQuery(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** Top-rated anime, highest average rating first. */
export async function kitsuTop(limit = 24): Promise<Anime[]> {
  const json = await fetchKitsu<KitsuListResponse>(
    `/anime${kitsuQuery({
      sort: "-averageRating",
      "page[limit]": limit,
      include: "genres",
    })}`,
  );
  return mapKitsuList(json);
}

/** Currently airing anime, by rating — the "this season" approximation. */
export async function kitsuSeasonNow(limit = 12): Promise<Anime[]> {
  const json = await fetchKitsu<KitsuListResponse>(
    `/anime${kitsuQuery({
      "filter[status]": "current",
      sort: "-averageRating",
      "page[limit]": limit,
      include: "genres",
    })}`,
  );
  return mapKitsuList(json);
}

/** Not-yet-aired anime, by rating. */
export async function kitsuUpcoming(limit = 12): Promise<Anime[]> {
  const json = await fetchKitsu<KitsuListResponse>(
    `/anime${kitsuQuery({
      "filter[status]": "upcoming",
      sort: "-averageRating",
      "page[limit]": limit,
      include: "genres",
    })}`,
  );
  return mapKitsuList(json);
}

/**
 * Homepage filtered rows: filter "airing" -> currently airing,
 * "upcoming" -> not yet aired, type "movie" -> subtype movie, else top
 * by rating. (The mock fallback in jikan.ts handles anything else.)
 */
export async function kitsuFiltered(params: {
  filter?: string;
  type?: string;
  limit?: number;
}): Promise<Anime[]> {
  const limit = params.limit ?? 12;
  const query: Record<string, string | number | undefined> = {
    sort: "-averageRating",
    "page[limit]": limit,
    include: "genres",
  };
  if (params.filter === "airing") query["filter[status]"] = "current";
  else if (params.filter === "upcoming") query["filter[status]"] = "upcoming";
  if (params.type === "movie") query["filter[subtype]"] = "movie";
  const json = await fetchKitsu<KitsuListResponse>(`/anime${kitsuQuery(query)}`);
  return mapKitsuList(json);
}

/** Title search — filter[text] must be URL-encoded (URLSearchParams does it). */
export async function kitsuSearch(query: string, limit = 24): Promise<Anime[]> {
  const q = query.trim();
  if (!q) return [];
  const json = await fetchKitsu<KitsuListResponse>(
    `/anime${kitsuQuery({
      "filter[text]": q,
      sort: "-averageRating",
      "page[limit]": limit,
      include: "genres",
    })}`,
  );
  // A genuine no-match is an empty list, not an error — unlike the
  // list getters above, do not throw here.
  const names = includedGenreNames(json);
  const mapped = (json.data ?? [])
    .map((r) => mapKitsuAnime(r, names))
    .filter((a) => a.images.jpg.image_url);
  rememberAnimeList(mapped);
  return mapped;
}

export interface KitsuPagedFilters {
  q?: string;
  year?: number;
  season?: string; // winter | spring | summer | fall
  type?: string; // TV | Movie | OVA | ONA | Special
  status?: string; // Airing | Finished | Upcoming
  minScore?: number;
  sort?: string; // score | popularity | newest | title
}

export interface KitsuPagedResult {
  data: Anime[];
  hasNextPage: boolean;
  total: number | null;
}

const KITSU_STATUS: Record<string, string> = {
  Airing: "current",
  Finished: "finished",
  Upcoming: "upcoming",
};

const KITSU_SUBTYPE: Record<string, string> = {
  TV: "TV",
  Movie: "movie",
  OVA: "OVA",
  ONA: "ONA",
  Special: "special",
  Music: "music",
};

const KITSU_SORT: Record<string, string> = {
  score: "-averageRating",
  popularity: "-userCount",
  newest: "-startDate",
  title: "canonicalTitle",
};

/**
 * Paginated Explore search on Kitsu. Only text / status / type / sort
 * are real Kitsu filters; year / season / minScore are applied
 * client-side (Kitsu has no working season filter and no rating
 * filter). Genre filtering is NOT attempted here — Kitsu genre data is
 * too sparse to filter on reliably, so the caller skips Kitsu when a
 * genre filter is set. Throws when client-side filtering leaves nothing
 * on a filter-only browse (so the caller falls through to the mock);
 * a text search with no matches returns an empty list (genuine no-match).
 */
export async function kitsuSearchPaged(
  filters: KitsuPagedFilters,
  page = 1,
  limit = 24,
): Promise<KitsuPagedResult> {
  const q = (filters.q ?? "").trim();
  const query: Record<string, string | number | undefined> = {
    sort: KITSU_SORT[filters.sort ?? "score"] ?? "-averageRating",
    "page[limit]": limit,
    "page[offset]": (page - 1) * limit,
    include: "genres",
  };
  if (q) query["filter[text]"] = q;
  if (filters.status && KITSU_STATUS[filters.status]) {
    query["filter[status]"] = KITSU_STATUS[filters.status];
  }
  if (filters.type && KITSU_SUBTYPE[filters.type]) {
    query["filter[subtype]"] = KITSU_SUBTYPE[filters.type];
  }
  const json = await fetchKitsu<KitsuListResponse>(`/anime${kitsuQuery(query)}`);
  const names = includedGenreNames(json);
  let items = (json.data ?? [])
    .map((r) => mapKitsuAnime(r, names))
    .filter((a) => a.images.jpg.image_url);
  // Client-side filters (Kitsu cannot do these server-side).
  if (filters.year) items = items.filter((a) => a.year === filters.year);
  if (filters.season) items = items.filter((a) => a.season === filters.season);
  const minScore = filters.minScore;
  if (minScore != null && minScore > 0) {
    items = items.filter((a) => (a.score ?? 0) >= minScore);
  }
  if (!items.length && !q) {
    throw new Error("Kitsu returned no usable anime for these filters");
  }
  rememberAnimeList(items);
  return {
    data: items,
    hasNextPage: Boolean(json.links?.next),
    total: json.meta?.count ?? null,
  };
}

/**
 * One anime by synthetic mal_id (2,000,000 + Kitsu id). Returns null
 * for ids outside the Kitsu range — those belong to Jikan/AniList.
 * Throws on fetch failure so the caller tries the next source.
 */
export async function kitsuById(syntheticId: string): Promise<Anime | null> {
  const num = Number(syntheticId);
  if (!Number.isFinite(num) || num < KITSU_OFFSET) return null;
  const json = await fetchKitsu<{ data?: KitsuAnimeResource | null }>(
    `/anime/${num - KITSU_OFFSET}?include=genres`,
  );
  if (!json.data) return null;
  const names = includedGenreNames(json as KitsuListResponse);
  const anime = mapKitsuAnime(json.data, names);
  rememberAnimeList([anime]);
  return anime;
}

/** Full Kitsu genre list (62 genres) for the Explore genre chips. */
export async function kitsuGenres(): Promise<AnimeGenre[]> {
  const json = await fetchKitsu<{
    data?: { id: string; attributes?: { name?: string | null } }[] | null;
  }>(`/genres${kitsuQuery({ "page[limit]": 100 })}`);
  const out: AnimeGenre[] = [];
  for (const g of json.data ?? []) {
    const name = g.attributes?.name;
    if (name) out.push({ mal_id: anilistGenreId(name), name });
  }
  if (!out.length) throw new Error("Kitsu returned no genres");
  return out;
}
