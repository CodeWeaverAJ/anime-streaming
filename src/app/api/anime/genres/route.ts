// GET /api/anime/genres — genre list for Explore filters.
// Cached 24h (genres almost never change).
import { getGenres } from "@/lib/jikan";
import { apiJson } from "@/lib/api-response";

export const revalidate = 86400;

export async function GET() {
  const data = await getGenres();
  return apiJson({ data }, 86400);
}
