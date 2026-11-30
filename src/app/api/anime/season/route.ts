// GET /api/anime/season?limit=12 — anime airing this season.
// Supabase list cache first (15 min), then Jikan -> AniList -> Kitsu -> mock.
// Mock results are never cached; a stale cached entry is served instead
// of the mock when both upstreams fail. Cached 15 min (season/airing
// data changes more often than top lists).
import { getSeasonNow } from "@/lib/jikan";
import { withCache } from "@/lib/supabase-cache";
import { apiJson, limitParam } from "@/lib/api-response";

export const revalidate = 900;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const limit = limitParam(url, 12);
  const r = await withCache(
    "anime_list_cache",
    "cache_key",
    `season?limit=${limit}`,
    900,
    "upstream",
    () => getSeasonNow(limit),
    (v) => !v.fromMock,
  );
  return apiJson(r, 900);
}
