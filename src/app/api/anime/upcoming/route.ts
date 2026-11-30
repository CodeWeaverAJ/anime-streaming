// GET /api/anime/upcoming?limit=12 — upcoming / next-season anime.
// Supabase list cache first (1h), then Jikan -> AniList -> Kitsu -> mock.
// Mock results are never cached; a stale cached entry is served instead
// of the mock when both upstreams fail. Cached 1h.
import { getUpcoming } from "@/lib/jikan";
import { withCache } from "@/lib/supabase-cache";
import { apiJson, limitParam } from "@/lib/api-response";

export const revalidate = 3600;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const limit = limitParam(url, 12);
  const r = await withCache(
    "anime_list_cache",
    "cache_key",
    `upcoming?limit=${limit}`,
    3600,
    "upstream",
    () => getUpcoming(limit),
    (v) => !v.fromMock,
  );
  return apiJson(r, 3600);
}
