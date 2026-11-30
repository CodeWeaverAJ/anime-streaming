// GET /api/anime/[id]/episodes?page=1 — episode list for one anime.
// Server-side: Supabase episode cache first (1h; key includes the page),
// then Jikan /anime/{id}/episodes for titles — AniList has no per-episode
// titles. If Jikan fails, the episode count is used instead: a plain
// numbered list (Episode 1..N, no invented titles or dates) from the
// anime's own known total — Kitsu titles from Kitsu's episodeCount, any
// other title from the detail data (live AniList, the session cache, or
// the built-in mock). Only when the count is genuinely unknown does the
// route return available:false. Only results with available:true are
// cached; a stale cached entry is served instead of available:false when
// Jikan fails. Cached 1h.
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
