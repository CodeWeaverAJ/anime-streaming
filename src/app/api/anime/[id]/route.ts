// GET /api/anime/[id] — one anime by MAL id (or synthetic AniList id).
// Server-side: Jikan -> AniList by id -> mock. The client-side session
// cache fallback (exact card just tapped) lives in src/lib/api-client.ts,
// because sessionStorage does not exist on the server.
// Cached 1h.
import { getAnimeById } from "@/lib/jikan";
import { apiJson } from "@/lib/api-response";

export const revalidate = 3600;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const r = await getAnimeById(id);
  return apiJson(r, 3600);
}
