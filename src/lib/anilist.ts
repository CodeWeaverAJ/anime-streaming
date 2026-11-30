// AniList GraphQL (https://graphql.anilist.co) — free, public, no key needed.
// SERVER FIRST, BROWSER SECOND (1 Dec 2026): called from the /api/anime/*
// Route Handlers via src/lib/jikan.ts, and as a direct browser fallback
// from src/lib/api-client.ts when the server only had mock data (the
// Vercel server cannot reach AniList, but a real user's browser can).
// Fallback data source when Jikan is unreachable from the server
// (rate-limited / blocked on some networks, reported 30 Nov 2026).
// Metadata and posters only, same as Jikan — no video, no scraping.
// AniList ids differ from MAL ids: when AniList returns no idMal we use a
// synthetic mal_id (1_000_000 + AniList id) so the existing Anime type,
// cards and /anime/[id] links keep working; getAnimeById reverses it.

import type { Anime, AnimeGenre, AnimeCharacter } from "./jikan";
import { rememberAnime, rememberAnimeList } from "./anime-cache";

const ENDPOINT = "https://graphql.anilist.co";
const FETCH_TIMEOUT_MS = 8000;
// Real MAL ids are well under 1,000,000; synthetic ids live above it.
const SYNTHETIC_OFFSET = 1_000_000;

// Jikan genre ids for the AniList genre names we are likely to see.
// (Action 1, Adventure 2, Fantasy 10, Drama 8, Supernatural 37 match the
// mock data in jikan.ts.) Unknown names get a stable synthetic id.
const GENRE_IDS: Record<string, number> = {
  Action: 1,
  Adventure: 2,
  Comedy: 4,
  Drama: 8,
  Fantasy: 10,
  Horror: 14,
  Mystery: 7,
  Romance: 22,
  "Sci-Fi": 24,
  "Slice of Life": 36,
  Sports: 30,
  Supernatural: 37,
  Suspense: 41,
  Ecchi: 9,
  "Boys Love": 28,
  "Girls Love": 26,
  "Award Winning": 46,
  Gourmet: 47,
  Erotica: 49,
  Psychological: 40,
  Thriller: 41,
  Historical: 13,
  Military: 38,
  Mecha: 17,
  Music: 18,
  School: 23,
  Shounen: 27,
  Shoujo: 25,
  Seinen: 42,
  Josei: 45,
  Isekai: 63,
  "Super Power": 31,
  Vampire: 32,
  Parody: 19,
  "Martial Arts": 16,
  Demons: 6,
  Game: 11,
  Harem: 35,
  "Space": 29,
  Cars: 3,
  Kids: 15,
  Police: 39,
};

export function anilistGenreId(name: string): number {
  const known = GENRE_IDS[name];
  if (known) return known;
  // Stable synthetic id for display-only genres (never a real Jikan id).
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 10000;
  return 10000 + hash;
}

export function anilistGenreName(genreId: number): string | undefined {
  for (const [name, id] of Object.entries(GENRE_IDS)) {
    if (id === genreId) return name;
  }
  return undefined;
}

interface AniListMedia {
  id: number;
  idMal?: number | null;
  title?: { romaji?: string | null; english?: string | null; native?: string | null } | null;
  coverImage?: { large?: string | null; extraLarge?: string | null } | null;
  averageScore?: number | null;
  popularity?: number | null;
  episodes?: number | null;
  status?: string | null;
  season?: string | null;
  seasonYear?: number | null;
  startDate?: { year?: number | null } | null;
  description?: string | null;
  genres?: string[] | null;
  format?: string | null;
  duration?: number | null;
  trailer?: { id?: string | null; site?: string | null; thumbnail?: string | null } | null;
  studios?: { nodes?: { name?: string | null }[] | null } | null;
}

const MEDIA_FIELDS = `
  id idMal
  title { romaji english native }
  coverImage { large extraLarge }
  averageScore popularity episodes status season seasonYear
  startDate { year }
  description genres format duration
  trailer { id site thumbnail }
  studios { nodes { name } }
`;

const STATUS_MAP: Record<string, string> = {
  FINISHED: "Finished Airing",
  RELEASING: "Currently Airing",
  NOT_YET_RELEASED: "Not yet aired",
  CANCELLED: "Cancelled",
  HIATUS: "Hiatus",
};

const FORMAT_MAP: Record<string, string> = {
  TV: "TV",
  TV_SHORT: "TV",
  MOVIE: "Movie",
  SPECIAL: "Special",
  OVA: "OVA",
  ONA: "ONA",
  MUSIC: "Music",
};

function stripHtml(text: string | null | undefined): string | null {
  if (!text) return null;
  return text
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function mapAniListMedia(m: AniListMedia): Anime {
  const imageUrl =
    m.coverImage?.large ?? m.coverImage?.extraLarge ?? "";
  return {
    mal_id: m.idMal ?? SYNTHETIC_OFFSET + m.id,
    title: m.title?.romaji ?? m.title?.english ?? "Unknown",
    title_english: m.title?.english ?? null,
    title_japanese: m.title?.native ?? null,
    images: {
      jpg: {
        image_url: imageUrl,
        large_image_url: m.coverImage?.extraLarge ?? imageUrl,
      },
    },
    score: m.averageScore != null ? m.averageScore / 10 : null,
    popularity: m.popularity ?? null,
    episodes: m.episodes ?? null,
    status: m.status ? (STATUS_MAP[m.status] ?? m.status) : null,
    year: m.seasonYear ?? m.startDate?.year ?? null,
    season: m.season ? m.season.toLowerCase() : null,
    synopsis: stripHtml(m.description),
    genres: (m.genres ?? []).map((name) => ({ mal_id: anilistGenreId(name), name })),
    rating: null,
    type: m.format ? (FORMAT_MAP[m.format] ?? m.format) : null,
    duration: m.duration ? `${m.duration} min per ep` : null,
    trailer:
      m.trailer?.site === "youtube" && m.trailer.id
        ? { youtube_id: m.trailer.id, url: `https://www.youtube.com/watch?v=${m.trailer.id}` }
        : null,
    studios: (m.studios?.nodes ?? [])
      .filter((s) => s?.name)
      .map((s) => ({ name: s.name as string })),
  };
}

async function fetchAniList<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (json.errors?.length) throw new Error(`AniList ${json.errors[0].message}`);
  if (!json.data) throw new Error("AniList empty response");
  return json.data;
}

const PAGE_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $status: MediaStatus, $format: MediaFormat, $season: MediaSeason, $seasonYear: Int, $search: String, $genre: String, $genre_in: [String], $averageScore_greater: Int, $startDate_greater: FuzzyDateInt, $startDate_lesser: FuzzyDateInt) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage total }
      media(sort: $sort, status: $status, format: $format, season: $season, seasonYear: $seasonYear, search: $search, genre: $genre, genre_in: $genre_in, averageScore_greater: $averageScore_greater, startDate_greater: $startDate_greater, startDate_lesser: $startDate_lesser, type: ANIME) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

export interface AniListPageOptions {
  sort?: string[];
  status?: string;
  format?: string;
  season?: string;
  seasonYear?: number;
  search?: string;
  genre?: string;
  genres?: string[];
  minScore?: number;
  startDateGreater?: number;
  startDateLesser?: number;
}

export interface AniListPagedResult {
  data: Anime[];
  hasNextPage: boolean;
  total: number | null;
}

/** Paginated AniList list, with pageInfo — used by Explore pagination. */
export async function anilistPagePaged(
  limit = 12,
  page = 1,
  opts: AniListPageOptions = {},
): Promise<AniListPagedResult> {
  const data = await fetchAniList<{
    Page: { pageInfo?: { hasNextPage?: boolean; total?: number | null }; media: AniListMedia[] };
  }>(PAGE_QUERY, {
    page,
    perPage: limit,
    sort: opts.sort ?? ["SCORE_DESC"],
    status: opts.status ?? null,
    format: opts.format ?? null,
    season: opts.season ?? null,
    seasonYear: opts.seasonYear ?? null,
    search: opts.search ?? null,
    genre: opts.genre ?? null,
    genre_in: opts.genres?.length ? opts.genres : null,
    averageScore_greater: opts.minScore != null ? Math.round(opts.minScore * 10) : null,
    startDate_greater: opts.startDateGreater ?? null,
    startDate_lesser: opts.startDateLesser ?? null,
  });
  const mapped = (data.Page.media ?? []).map(mapAniListMedia);
  rememberAnimeList(mapped);
  return {
    data: mapped,
    hasNextPage: data.Page.pageInfo?.hasNextPage ?? mapped.length >= limit,
    total: data.Page.pageInfo?.total ?? null,
  };
}

export async function anilistPage(limit = 12, opts: AniListPageOptions = {}): Promise<Anime[]> {
  return (await anilistPagePaged(limit, 1, opts)).data;
}

/** Studio filter — AniList has no studio argument on the Page media list,
 * so it is done through the Studio type's own media connection. This is
 * server-side, not a client-side filter of the loaded page. Returns null
 * when no studio matches the name. */
const STUDIO_MEDIA_QUERY = `
  query ($search: String, $page: Int, $perPage: Int) {
    Studio(search: $search) {
      id
      name
      media(sort: [POPULARITY_DESC], page: $page, perPage: $perPage) {
        pageInfo { hasNextPage total }
        nodes {
          ${MEDIA_FIELDS}
        }
      }
    }
  }
`;

export async function anilistByStudio(
  studioName: string,
  limit = 24,
  page = 1,
): Promise<AniListPagedResult | null> {
  const data = await fetchAniList<{
    Studio: { id: number; name: string; media?: { pageInfo?: { hasNextPage?: boolean; total?: number | null }; nodes?: AniListMedia[] } | null } | null;
  }>(STUDIO_MEDIA_QUERY, { search: studioName.trim(), page, perPage: limit });
  if (!data.Studio?.media) return null;
  const mapped = (data.Studio.media.nodes ?? []).map(mapAniListMedia);
  rememberAnimeList(mapped);
  return {
    data: mapped,
    hasNextPage: data.Studio.media.pageInfo?.hasNextPage ?? mapped.length >= limit,
    total: data.Studio.media.pageInfo?.total ?? null,
  };
}

export async function anilistSearch(query: string, genreName?: string, limit = 24): Promise<Anime[]> {
  return anilistPage(limit, {
    sort: ["SCORE_DESC"],
    search: query.trim() || undefined,
    genre: genreName,
  });
}

/**
 * By-id lookups use TWO separate queries, each with ONE variable only.
 * The old single query sent the other variable as null
 * (`Media(id: $id, idMal: $idMal)` with idMal: null), and AniList's
 * single-object Media query can treat an explicit null as a filter and
 * return null — while the Page list query (which also sends nulls) works
 * fine. That mismatch is the most likely reason list rows loaded but
 * tapping an AniList-only card said "Anime not found": the card's
 * synthetic id (1,000,000 + AniList id) only exists in AniList, so a
 * null Media result fell through to the 6 mock anime, which have no
 * synthetic id, and getAnimeById returned null.
 */
const MEDIA_BY_ANILIST_ID_QUERY = `
  query ($id: Int) {
    Media(id: $id) {
      ${MEDIA_FIELDS}
    }
  }
`;

const MEDIA_BY_MAL_ID_QUERY = `
  query ($idMal: Int) {
    Media(idMal: $idMal) {
      ${MEDIA_FIELDS}
    }
  }
`;

/** Fetch one anime by MAL id (or by synthetic id, which reverses to an AniList id).
 * Kitsu synthetic ids (2,000,000+) are NOT AniList ids — sending one
 * here would query AniList id (num - 1,000,000) and could return a
 * DIFFERENT anime's data, so they are refused outright. */
export async function anilistByMalId(id: string): Promise<Anime | null> {
  const num = Number(id);
  if (!Number.isFinite(num)) return null;
  if (num >= 2_000_000) return null; // Kitsu id — see src/lib/kitsu.ts.
  let media: AniListMedia | null = null;
  if (num >= SYNTHETIC_OFFSET) {
    const data = await fetchAniList<{ Media: AniListMedia | null }>(MEDIA_BY_ANILIST_ID_QUERY, {
      id: num - SYNTHETIC_OFFSET,
    });
    media = data.Media;
  } else {
    const data = await fetchAniList<{ Media: AniListMedia | null }>(MEDIA_BY_MAL_ID_QUERY, {
      idMal: num,
    });
    media = data.Media;
    // Some ids in links may be AniList ids rather than MAL ids.
    if (!media) {
      const retry = await fetchAniList<{ Media: AniListMedia | null }>(MEDIA_BY_ANILIST_ID_QUERY, {
        id: num,
      });
      media = retry.Media;
    }
  }
  const mapped = media ? mapAniListMedia(media) : null;
  rememberAnime(mapped);
  return mapped;
}

/**
 * Fallback for a detail page whose id lookup returned nothing: find the
 * anime by title. Used with the title of the card the user just tapped
 * (kept in the session cache in jikan.ts), so a failed by-id lookup does
 * not have to end in "Anime not found".
 */
export async function anilistByTitle(title: string): Promise<Anime | null> {
  const q = title.trim();
  if (!q) return null;
  const results = await anilistSearch(q, undefined, 5);
  if (!results.length) return null;
  const lower = q.toLowerCase();
  const exact =
    results.find((a) => (a.title ?? "").toLowerCase() === lower) ??
    results.find((a) => (a.title_english ?? "").toLowerCase() === lower) ??
    results.find((a) => (a.title ?? "").toLowerCase().startsWith(lower));
  const found = exact ?? results[0];
  rememberAnime(found);
  return found;
}


// --- Characters (Phase 2, Step 2) ---
// AniList Media.characters connection. Two separate queries, one variable
// each (same null-variable lesson as the by-id fix): by AniList id for
// synthetic ids, by MAL id otherwise. Voice actors are queried without a
// language argument (the Staff language field is not reliably present);
// Jikan remains the primary source and supplies the language.

interface AniListCharacterEdge {
  role?: string | null;
  node?: { id?: number | null; name?: { full?: string | null } | null; image?: { large?: string | null } | null } | null;
  voiceActors?: { id?: number | null; name?: { full?: string | null } | null; image?: { large?: string | null } | null }[] | null;
}

const CHARACTERS_FIELDS = `
  characters(perPage: 25, sort: [ROLE, RELEVANCE]) {
    edges {
      role
      node { id name { full } image { large } }
      voiceActors { id name { full } image { large } }
    }
  }
`;

function mapAniListCharacters(edges: AniListCharacterEdge[] | null | undefined): AnimeCharacter[] {
  return (edges ?? [])
    .filter((e) => e?.node?.name?.full)
    .map((e) => ({
      name: e.node!.name!.full as string,
      image_url: e.node!.image?.large ?? null,
      role: e.role === "MAIN" ? "Main" : e.role === "SUPPORTING" ? "Supporting" : "Background",
      voice_actors: (e.voiceActors ?? [])
        .filter((v) => v?.name?.full)
        .map((v) => ({ name: v.name!.full as string, language: null, image_url: v.image?.large ?? null })),
    }));
}

export async function anilistCharacters(id: string): Promise<AnimeCharacter[]> {
  const num = Number(id);
  if (!Number.isFinite(num)) return [];
  if (num >= 2_000_000) return []; // Kitsu id — never an AniList id.
  if (num >= SYNTHETIC_OFFSET) {
    const data = await fetchAniList<{ Media: { characters?: { edges?: AniListCharacterEdge[] } | null } | null }>(
      `query ($id: Int) { Media(id: $id) { ${CHARACTERS_FIELDS} } }`,
      { id: num - SYNTHETIC_OFFSET },
    );
    return mapAniListCharacters(data.Media?.characters?.edges);
  }
  const byMal = await fetchAniList<{ Media: { characters?: { edges?: AniListCharacterEdge[] } | null } | null }>(
    `query ($idMal: Int) { Media(idMal: $idMal) { ${CHARACTERS_FIELDS} } }`,
    { idMal: num },
  );
  if (byMal.Media?.characters?.edges?.length) return mapAniListCharacters(byMal.Media.characters.edges);
  const byId = await fetchAniList<{ Media: { characters?: { edges?: AniListCharacterEdge[] } | null } | null }>(
    `query ($id: Int) { Media(id: $id) { ${CHARACTERS_FIELDS} } }`,
    { id: num },
  );
  return mapAniListCharacters(byId.Media?.characters?.edges);
}

export async function anilistGenres(): Promise<AnimeGenre[]> {
  const data = await fetchAniList<{ GenreCollection: string[] }>(
    `query { GenreCollection }`,
    {},
  );
  return (data.GenreCollection ?? []).map((name) => ({
    mal_id: anilistGenreId(name),
    name,
  }));
}

/** Current AniList season (WINTER/SPRING/SUMMER/FALL) for "this season" rows. */
export function currentSeason(): { season: string; seasonYear: number } {
  const now = new Date();
  const month = now.getMonth(); // 0-based
  const season =
    month <= 2 ? "WINTER" : month <= 5 ? "SPRING" : month <= 8 ? "SUMMER" : "FALL";
  return { season, seasonYear: now.getFullYear() };
}

// --- Airing schedule (Phase 3) ---
// AniList AiringSchedule gives exact airing timestamps (airingAt, unix
// seconds) — the only source here with real countdown data. Jikan's
// /schedules gives broadcast weekday + JST time, which we convert to the
// next occurrence below as the fallback.

export interface AniListAiringEntry {
  mal_id: number;
  title: string;
  title_english?: string | null;
  image_url: string;
  episode: number;
  airingAt: number; // unix seconds (UTC)
  score?: number | null;
  status?: string | null;
}

const AIRING_SCHEDULE_QUERY = `
  query ($page: Int, $perPage: Int, $airingAt_greater: Int, $airingAt_lesser: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      airingSchedules(airingAt_greater: $airingAt_greater, airingAt_lesser: $airingAt_lesser, sort: TIME) {
        episode
        airingAt
        media {
          id idMal
          title { romaji english }
          coverImage { large }
          averageScore episodes status
        }
      }
    }
  }
`;

export async function anilistAiringSchedule(
  fromUnix: number,
  toUnix: number,
  limit = 50,
): Promise<AniListAiringEntry[]> {
  const data = await fetchAniList<{
    Page: {
      pageInfo?: { hasNextPage?: boolean };
      airingSchedules: {
        episode: number;
        airingAt: number;
        media: AniListMedia;
      }[];
    };
  }>(AIRING_SCHEDULE_QUERY, {
    page: 1,
    perPage: limit,
    airingAt_greater: fromUnix,
    airingAt_lesser: toUnix,
  });
  return (data.Page.airingSchedules ?? [])
    .filter((s) => s?.media)
    .map((s) => {
      const m = mapAniListMedia(s.media);
      return {
        mal_id: m.mal_id,
        title: m.title,
        title_english: m.title_english,
        image_url: m.images.jpg.image_url,
        episode: s.episode,
        airingAt: s.airingAt,
        score: m.score,
        status: m.status,
      };
    });
}
