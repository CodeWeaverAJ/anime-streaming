// GET /api/anime/[id] — one anime by MAL id (or synthetic AniList id).
// Server-side: Supabase detail cache first (1h), then Jikan -> AniList -> Kitsu
// by id -> mock. Only real results are cached (a null or mock result is
// never stored); a stale cached entry is served instead of the mock when
// both upstreams fail. The client-side session cache fallback (exact card
// just tapped) lives in src/lib/api-client.ts, because sessionStorage
// does not exist on the server. Cached 1h.
import { getAnimeById } from "@/lib/jikan";
import { withCache } from "@/lib/supabase-cache";
import { apiJson } from "@/lib/api-response";

export const revalidate = 3600;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const r = await withCache(
    "anime_detail_cache",
    "mal_id",
    id,
    3600,
    "upstream",
    () => getAnimeById(id),
    (v) => v.data !== null && !v.fromMock,
  );
  return apiJson(r, 3600);
}
