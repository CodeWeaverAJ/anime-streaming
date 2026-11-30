// GET /api/anime/top?limit=24 — top-rated anime.
// Server-side: Jikan first, AniList then Kitsu fallback, mock only if all fail.
// Supabase list cache first (1h): fresh cached real data is served with
// no upstream call, and a stale cached entry is served instead of the
// mock when both upstreams fail. Mock results are never cached.
// Cached 1h (lists change slowly).
import { getTopAnime } from "@/lib/jikan";
import { withCache } from "@/lib/supabase-cache";
import { apiJson, limitParam } from "@/lib/api-response";

export const revalidate = 3600;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const limit = limitParam(url, 24);
  const r = await withCache(
    "anime_list_cache",
    "cache_key",
    `top?limit=${limit}`,
    3600,
    "upstream",
    () => getTopAnime(limit),
    (v) => !v.fromMock,
  );
  return apiJson(r, 3600);
}
