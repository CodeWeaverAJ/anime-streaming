// GET /api/anime/upcoming?limit=12 — upcoming / next-season anime.
// Cached 1h.
import { getUpcoming } from "@/lib/jikan";
import { apiJson, limitParam } from "@/lib/api-response";

export const revalidate = 3600;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const r = await getUpcoming(limitParam(url, 12));
  return apiJson(r, 3600);
}
