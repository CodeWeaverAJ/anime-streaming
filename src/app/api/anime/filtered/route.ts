// GET /api/anime/filtered?filter=airing|upcoming|bypopularity&type=movie&limit=12
// Filtered top lists: currently-airing (Schedule), movies (Movies page),
// upcoming, most popular. Supabase list cache first (30 min), then
// Jikan -> AniList -> Kitsu -> mock. Mock results are never cached; a stale cached
// entry is served instead of the mock when both upstreams fail.
// Cached 30 min.
import { getTopFiltered } from "@/lib/jikan";
import { withCache } from "@/lib/supabase-cache";
import { apiJson, limitParam } from "@/lib/api-response";

export const revalidate = 1800;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const filter = url.searchParams.get("filter") ?? undefined;
  const type = url.searchParams.get("type") ?? undefined;
  const limit = limitParam(url, 12);
  const key = `filtered?filter=${filter ?? ""}&type=${type ?? ""}&limit=${limit}`;
  const r = await withCache(
    "anime_list_cache",
    "cache_key",
    key,
    1800,
    "upstream",
    () => getTopFiltered({ filter, type, limit }),
    (v) => !v.fromMock,
  );
  return apiJson(r, 1800);
}
