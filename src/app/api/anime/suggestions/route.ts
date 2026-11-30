// GET /api/anime/suggestions?q=frieren — autocomplete suggestions (top 6).
// Supabase list cache first (10 min), then Jikan -> AniList -> Kitsu -> mock.
// Only real results are cached (fromMock is now reported by
// searchAnimeSuggestions); a stale cached entry is served instead of the
// mock when both upstreams fail. The response shape is unchanged: { data }.
// Cached 10 min.
import { searchAnimeSuggestions } from "@/lib/jikan";
import { withCache } from "@/lib/supabase-cache";
import { apiJson } from "@/lib/api-response";

export const revalidate = 600;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? "";
  const r = await withCache(
    "anime_list_cache",
    "cache_key",
    `suggestions?q=${q}`,
    600,
    "upstream",
    () => searchAnimeSuggestions(q),
    (v) => !v.fromMock && v.data.length > 0,
  );
  return apiJson({ data: r.data }, 600);
}
