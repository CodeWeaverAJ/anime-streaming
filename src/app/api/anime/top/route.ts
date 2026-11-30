// GET /api/anime/top?limit=24 — top-rated anime.
// Server-side: Jikan first, AniList fallback, mock only if both fail.
// Cached 1h (lists change slowly).
import { getTopAnime } from "@/lib/jikan";
import { apiJson, limitParam } from "@/lib/api-response";

export const revalidate = 3600;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const r = await getTopAnime(limitParam(url, 24));
  return apiJson(r, 3600);
}
