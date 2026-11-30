// GET /api/anime/[id]/episodes?page=1 — episode list for one anime.
// Server-side: Jikan /anime/{id}/episodes only — AniList has no per-episode
// titles, so if Jikan fails, available:false and the detail page says so
// honestly instead of inventing episode titles. Cached 1h.
import { getAnimeEpisodes } from "@/lib/jikan";
import { apiJson } from "@/lib/api-response";

export const revalidate = 3600;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(request.url);
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page") ?? 1) || 1));
  const r = await getAnimeEpisodes(id, page);
  return apiJson(r, 3600);
}
