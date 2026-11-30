// POST /api/anime/cache-seed — browser fallback seeding for the list cache.
// Why this exists (1 Dec 2026): the Vercel server cannot reach Jikan or
// AniList, so the server routes always fall back to the 6 mock anime and
// the Supabase cache stays empty. A real user's browser (e.g. AJ's phone
// in India) CAN reach AniList, so after a successful direct browser fetch
// the client fire-and-forgets the real items here, and later server loads
// serve them from the cache instead of the samples — even during an outage.
//
// Body: { key: string, items: Anime[], hasNextPage?: boolean, total?: number | null }
// - key must match a server list-cache key: top? / season? / upcoming? /
//   filtered? / search? (same strings the GET routes use as cache keys).
// - items: 1–25, each with a numeric mal_id, a non-empty title and a
//   non-empty images.jpg.image_url. Anything flagged fromMock (top-level
//   or per-item) is rejected. Items are sanitised to the known Anime
//   fields before storage, so stray client fields never reach the DB.
// - No Supabase keys configured = graceful no-op returning { saved: 0 }.
// - Never throws to the caller: invalid input is 400 { saved: 0 }, any
//   unexpected failure is 200 { saved: 0 }.
import { seedListCache } from "@/lib/supabase-cache";
import type { Anime, AnimeGenre } from "@/lib/jikan";

export const dynamic = "force-dynamic";

const MAX_ITEMS = 25;

// TTL per list type — same values the GET routes use, so a seeded entry
// expires exactly when a server-fetched one would.
const LIST_TTLS: { prefix: string; ttl: number }[] = [
  { prefix: "top?", ttl: 3600 },
  { prefix: "season?", ttl: 900 },
  { prefix: "upcoming?", ttl: 3600 },
  { prefix: "filtered?", ttl: 1800 },
  { prefix: "search?", ttl: 600 },
];

function ttlForKey(key: string): number | null {
  for (const { prefix, ttl } of LIST_TTLS) {
    if (key.startsWith(prefix)) return ttl;
  }
  return null;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function nonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function cleanGenre(g: unknown): AnimeGenre | null {
  if (!isRecord(g)) return null;
  if (typeof g.mal_id !== "number" || !Number.isFinite(g.mal_id)) return null;
  if (!nonEmptyString(g.name)) return null;
  return { mal_id: g.mal_id, name: g.name };
}

function cleanGenreList(v: unknown): AnimeGenre[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.map(cleanGenre).filter((g): g is AnimeGenre => g !== null);
  return out.length ? out : undefined;
}

function cleanString(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function cleanNumber(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/** Keep only the known Anime fields, so nothing unexpected is stored. */
function cleanAnime(item: unknown): Anime | null {
  if (!isRecord(item)) return null;
  if (item.fromMock === true) return null; // Mock items are never seeded.
  if (typeof item.mal_id !== "number" || !Number.isFinite(item.mal_id)) return null;
  if (!nonEmptyString(item.title)) return null;
  const images = isRecord(item.images) ? item.images : null;
  const jpg = images && isRecord(images.jpg) ? images.jpg : null;
  if (!jpg || !nonEmptyString(jpg.image_url)) return null;

  const studios = Array.isArray(item.studios)
    ? item.studios
        .filter(isRecord)
        .filter((s) => nonEmptyString(s.name))
        .map((s) => ({ name: s.name as string }))
    : undefined;

  const trailer = isRecord(item.trailer)
    ? {
        youtube_id: cleanString(item.trailer.youtube_id) ?? null,
        url: cleanString(item.trailer.url) ?? null,
      }
    : null;

  const anime: Anime = {
    mal_id: item.mal_id,
    title: (item.title as string).trim(),
    images: {
      jpg: {
        image_url: jpg.image_url as string,
        large_image_url: cleanString(jpg.large_image_url),
      },
    },
  };
  const titleEnglish = cleanString(item.title_english);
  if (titleEnglish) anime.title_english = titleEnglish;
  const titleJapanese = cleanString(item.title_japanese);
  if (titleJapanese) anime.title_japanese = titleJapanese;
  const score = cleanNumber(item.score);
  if (score !== undefined) anime.score = score;
  const scoredBy = cleanNumber(item.scored_by);
  if (scoredBy !== undefined) anime.scored_by = scoredBy;
  const rank = cleanNumber(item.rank);
  if (rank !== undefined) anime.rank = rank;
  const popularity = cleanNumber(item.popularity);
  if (popularity !== undefined) anime.popularity = popularity;
  const episodes = cleanNumber(item.episodes);
  if (episodes !== undefined) anime.episodes = episodes;
  const status = cleanString(item.status);
  if (status) anime.status = status;
  const year = cleanNumber(item.year);
  if (year !== undefined) anime.year = year;
  const season = cleanString(item.season);
  if (season) anime.season = season;
  const synopsis = cleanString(item.synopsis);
  if (synopsis) anime.synopsis = synopsis;
  const genres = cleanGenreList(item.genres);
  if (genres) anime.genres = genres;
  const themes = cleanGenreList(item.themes);
  if (themes) anime.themes = themes;
  const demographics = cleanGenreList(item.demographics);
  if (demographics) anime.demographics = demographics;
  const rating = cleanString(item.rating);
  if (rating) anime.rating = rating;
  const type = cleanString(item.type);
  if (type) anime.type = type;
  const duration = cleanString(item.duration);
  if (duration) anime.duration = duration;
  if (studios?.length) anime.studios = studios;
  if (trailer && (trailer.youtube_id || trailer.url)) anime.trailer = trailer;
  return anime;
}

export async function POST(request: Request): Promise<Response> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ saved: 0, error: "invalid JSON" }, { status: 400 });
    }
    if (!isRecord(body)) {
      return Response.json({ saved: 0, error: "body must be an object" }, { status: 400 });
    }
    if (body.fromMock === true) {
      return Response.json({ saved: 0, error: "mock data is never seeded" }, { status: 400 });
    }
    const key = body.key;
    if (!nonEmptyString(key) || ttlForKey(key) === null) {
      return Response.json({ saved: 0, error: "unknown cache key" }, { status: 400 });
    }
    const ttl = ttlForKey(key) as number;
    const items = body.items;
    if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ITEMS) {
      return Response.json(
        { saved: 0, error: `items must be an array of 1-${MAX_ITEMS}` },
        { status: 400 },
      );
    }
    const cleaned: Anime[] = [];
    for (const item of items) {
      const a = cleanAnime(item);
      if (!a) {
        return Response.json(
          { saved: 0, error: "every item needs a numeric mal_id, a title and an image_url" },
          { status: 400 },
        );
      }
      cleaned.push(a);
    }
    // Search results carry pagination info; list results do not. Keep the
    // stored payload in exactly the shape the GET route returns.
    const payload: Record<string, unknown> = { data: cleaned, fromMock: false };
    if (typeof body.hasNextPage === "boolean") payload.hasNextPage = body.hasNextPage;
    if (typeof body.total === "number" || body.total === null) payload.total = body.total;

    const ok = await seedListCache(key, payload, ttl);
    return Response.json({ saved: ok ? cleaned.length : 0 });
  } catch (err) {
    // Cache failure must never break the caller — report zero saved.
    console.error("[cache-seed] failed:", err);
    return Response.json({ saved: 0 });
  }
}
