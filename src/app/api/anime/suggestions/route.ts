// GET /api/anime/suggestions?q=frieren — autocomplete suggestions (top 6).
// Cached 10 min.
import { searchAnimeSuggestions } from "@/lib/jikan";
import { apiJson } from "@/lib/api-response";

export const revalidate = 600;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? "";
  const data = await searchAnimeSuggestions(q);
  return apiJson({ data }, 600);
}
