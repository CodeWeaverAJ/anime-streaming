// GET /api/anime/genres — genre list for Explore filters.
// Supabase genre cache first (24h; single row, id = 1), then
// Jikan -> AniList -> Kitsu -> mock-derived list. Only real results are cached
// (fromMock is now reported by getGenres), so the short mock-derived
// genre list is never stored as if it were the real list. A stale cached
// entry is served instead of the mock list when both upstreams fail.
// The response shape is unchanged: { data }. Cached 24h (genres almost
// never change).
import { getGenres } from "@/lib/jikan";
import { withCache } from "@/lib/supabase-cache";
import { apiJson } from "@/lib/api-response";

export const revalidate = 86400;

export async function GET() {
  const r = await withCache(
    "anime_genre_cache",
    "id",
    1,
    86400,
    "upstream",
    () => getGenres(),
    (v) => !v.fromMock && v.data.length > 0,
  );
  return apiJson({ data: r.data }, 86400);
}
