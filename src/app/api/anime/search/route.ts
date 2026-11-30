// GET /api/anime/search?q=&genres=1,10&year=&season=&type=&status=
//   &minScore=&sort=&studio=&page=1&limit=24
// Explore search with all Phase 2 Step 1 filters + pagination.
// Supabase list cache first (10 min; the cache key is the full query
// string), then Jikan -> AniList -> Kitsu -> mock. Mock results are never cached;
// a stale cached entry is served instead of the mock when both upstreams
// fail. Cached 10 min (search results are per-query).
import { searchAnimePaged, type ExploreFilters } from "@/lib/jikan";
import { withCache } from "@/lib/supabase-cache";
import { apiJson, limitParam } from "@/lib/api-response";

export const revalidate = 600;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const p = url.searchParams;
  const page = Math.max(1, Number(p.get("page") ?? 1) || 1);
  // NB: filter out empty segments first — Number("") is 0, and a
  // genreIds of [0] would filter out every anime (no genre has id 0).
  const genreIds = (p.get("genres") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "")
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n));
  const limit = limitParam(url, 24);
  const filters: ExploreFilters = {
    q: p.get("q") ?? undefined,
    genreIds: genreIds.length ? genreIds : undefined,
    year: p.get("year") ? Number(p.get("year")) : undefined,
    season: p.get("season") ?? undefined,
    type: p.get("type") ?? undefined,
    status: p.get("status") ?? undefined,
    minScore: p.get("minScore") ? Number(p.get("minScore")) : undefined,
    sort: p.get("sort") ?? undefined,
    studio: p.get("studio") ?? undefined,
  };
  const r = await withCache(
    "anime_list_cache",
    "cache_key",
    `search?${p.toString()}`,
    600,
    "upstream",
    () => searchAnimePaged(filters, page, limit),
    (v) => !v.fromMock,
  );
  return apiJson(r, 600);
}
