// GET /api/anime/[id]/episodes?page=1 — episode list for one anime.
// Server-side: Supabase episode cache first (1h; key includes the page),
// then Jikan /anime/{id}/episodes for titles — AniList has no per-episode
// titles, so if Jikan fails, available:false and the detail page says so
// honestly instead of inventing episode titles. Kitsu titles (ids
// 2,000,000+) get a plain numbered list from Kitsu's episode count
// instead — Episode 1..N, no invented titles or dates. Only results
// with available:true are cached; a stale cached entry is served instead
// of available:false when Jikan fails. Cached 1h.
import { getAnimeEpisodes } from "@/lib/jikan";
import { withCache } from "@/lib/supabase-cache";
import { apiJson } from "@/lib/api-response";

export const revalidate = 3600;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(request.url);
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page") ?? 1) || 1));
  const r = await withCache(
    "anime_episode_cache",
    "cache_key",
    `${id}?page=${page}`,
    3600,
    "upstream",
    () => getAnimeEpisodes(id, page),
    (v) => v.available,
  );
  return apiJson(r, 3600);
}
