// AI stub — simple genre-similarity recommendations, no API key, no chatbot.
// "More like this" = other anime sharing the most genres, then highest score.
// A real recommendation engine (embeddings / OpenAI) can replace this later.

import type { Anime } from "./jikan";

export function recommendSimilar(current: Anime, pool: Anime[], limit = 6): Anime[] {
  const currentGenres = new Set((current.genres ?? []).map((g) => g.mal_id));
  if (currentGenres.size === 0) return pool.filter((a) => a.mal_id !== current.mal_id).slice(0, limit);
  return pool
    .filter((a) => a.mal_id !== current.mal_id)
    .map((a) => ({
      anime: a,
      shared: (a.genres ?? []).filter((g) => currentGenres.has(g.mal_id)).length,
    }))
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.shared - a.shared || (b.anime.score ?? 0) - (a.anime.score ?? 0))
    .slice(0, limit)
    .map((x) => x.anime);
}
