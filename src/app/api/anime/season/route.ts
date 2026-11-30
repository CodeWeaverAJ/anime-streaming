// GET /api/anime/season?limit=12 — anime airing this season.
// Cached 15 min (season/airing data changes more often than top lists).
import { getSeasonNow } from "@/lib/jikan";
import { apiJson, limitParam } from "@/lib/api-response";

export const revalidate = 900;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const r = await getSeasonNow(limitParam(url, 12));
  return apiJson(r, 900);
}
