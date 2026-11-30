// GET /api/anime/filtered?filter=airing|upcoming|bypopularity&type=movie&limit=12
// Filtered top lists: currently-airing (Schedule), movies (Movies page),
// upcoming, most popular. Cached 30 min.
import { getTopFiltered } from "@/lib/jikan";
import { apiJson, limitParam } from "@/lib/api-response";

export const revalidate = 1800;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const r = await getTopFiltered({
    filter: url.searchParams.get("filter") ?? undefined,
    type: url.searchParams.get("type") ?? undefined,
    limit: limitParam(url, 12),
  });
  return apiJson(r, 1800);
}
