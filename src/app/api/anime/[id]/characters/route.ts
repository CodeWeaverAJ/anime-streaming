// GET /api/anime/[id]/characters — characters + voice actors for one anime.
// Server-side: Jikan /anime/{id}/characters first (voice actors + language),
// AniList characters fallback, empty + available:false if both fail.
// Cached 1h.
import { getAnimeCharacters } from "@/lib/jikan";
import { apiJson } from "@/lib/api-response";

export const revalidate = 3600;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const r = await getAnimeCharacters(id);
  return apiJson(r, 3600);
}
