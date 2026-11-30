// GET /api/anime/[id]/characters — characters + voice actors for one anime.
// Server-side: Supabase character cache first (1h), then Jikan
// /anime/{id}/characters (voice actors + language), AniList characters
// fallback, empty + available:false if both fail. Only results with
// available:true are cached; a stale cached entry is served instead of
// available:false when both sources fail. Cached 1h.
import { getAnimeCharacters } from "@/lib/jikan";
import { withCache } from "@/lib/supabase-cache";
import { apiJson } from "@/lib/api-response";

export const revalidate = 3600;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const r = await withCache(
    "anime_character_cache",
    "mal_id",
    id,
    3600,
    "upstream",
    () => getAnimeCharacters(id),
    (v) => v.available,
  );
  return apiJson(r, 3600);
}
