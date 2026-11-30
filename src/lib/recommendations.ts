// Recommendations — Phase 7: weighted similarity, not just genre count.
// Scoring for one candidate against one seed anime:
//   shared genre          +3 each
//   shared theme/demographic +2 each
//   same studio           +2
//   score within 0.5      +2, within 1.0 +1
//   same decade           +1
//   popularity (top 100)  +1
// recommendFromLibrary aggregates several seeds: Watching and Completed
// count double, Plan to Watch counts once, so the picks follow what the
// user actually watched, not just what they saved. No API key, no
// embeddings — everything is computed from Jikan / AniList metadata.
// recommendWithReasons also returns short human-readable reasons.

import type { Anime } from "./jikan";
import type { LibraryItem } from "./library";

export interface ScoredRecommendation {
  anime: Anime;
  score: number;
  reasons: string[];
}

function genreNames(a: Anime): Set<string> {
  return new Set((a.genres ?? []).map((g) => g.name));
}

function themeNames(a: Anime): Set<string> {
  return new Set([
    ...(a.themes ?? []).map((g) => g.name),
    ...(a.demographics ?? []).map((g) => g.name),
  ]);
}

function studioNames(a: Anime): Set<string> {
  return new Set((a.studios ?? []).map((s) => s.name));
}

export function scoreSimilarity(seed: Anime, candidate: Anime): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  const sharedGenres = [...genreNames(seed)].filter((g) => genreNames(candidate).has(g));
  if (sharedGenres.length) {
    score += sharedGenres.length * 3;
    reasons.push(`Shares ${sharedGenres.slice(0, 3).join(", ")}`);
  }

  const sharedThemes = [...themeNames(seed)].filter((t) => themeNames(candidate).has(t));
  if (sharedThemes.length) {
    score += sharedThemes.length * 2;
    reasons.push(`Also ${sharedThemes.slice(0, 2).join(", ")}`);
  }

  const sharedStudios = [...studioNames(seed)].filter((s) => studioNames(candidate).has(s));
  if (sharedStudios.length) {
    score += 2;
    reasons.push(`Same studio: ${sharedStudios[0]}`);
  }

  if (seed.score != null && candidate.score != null) {
    const diff = Math.abs(seed.score - candidate.score);
    if (diff <= 0.5) {
      score += 2;
      reasons.push("Similarly rated");
    } else if (diff <= 1) {
      score += 1;
    }
  }

  if (seed.year != null && candidate.year != null && Math.floor(seed.year / 10) === Math.floor(candidate.year / 10)) {
    score += 1;
    reasons.push("Same era");
  }

  if (candidate.popularity != null && candidate.popularity <= 100) {
    score += 1;
    reasons.push("Very popular");
  }

  if (seed.type && candidate.type && seed.type === candidate.type) {
    score += 1;
  }

  return { score, reasons };
}

export function recommendWithReasons(
  seed: Anime,
  pool: Anime[],
  limit = 6,
): ScoredRecommendation[] {
  return pool
    .filter((a) => a.mal_id !== seed.mal_id)
    .map((a) => ({ anime: a, ...scoreSimilarity(seed, a) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.anime.score ?? 0) - (a.anime.score ?? 0))
    .slice(0, limit);
}

/** Backwards-compatible: same signature as the old genre-only stub. */
export function recommendSimilar(current: Anime, pool: Anime[], limit = 6): Anime[] {
  return recommendWithReasons(current, pool, limit).map((r) => r.anime);
}

/**
 * Personal recommendations from the whole library. Each library item is a
 * seed; Watching / Completed weigh double, Plan to Watch weighs once.
 * Returns the top candidates with their best reason.
 */
export function recommendFromLibrary(
  seeds: { anime: Anime; weight: number; libraryStatus?: string }[],
  pool: Anime[],
  limit = 12,
): ScoredRecommendation[] {
  const seedIds = new Set(seeds.map((s) => s.anime.mal_id));
  const totals = new Map<number, ScoredRecommendation>();
  for (const { anime: seed, weight, libraryStatus } of seeds) {
    for (const r of recommendWithReasons(seed, pool, pool.length)) {
      if (seedIds.has(r.anime.mal_id)) continue;
      const prev = totals.get(r.anime.mal_id);
      const weighted = r.score * weight;
      if (!prev || weighted > prev.score) {
        totals.set(r.anime.mal_id, {
          anime: r.anime,
          score: weighted,
          reasons: [
            `Because you ${statusPhrase(libraryStatus)} ${seed.title_english ?? seed.title}`,
            ...r.reasons,
          ].slice(0, 2),
        });
      } else {
        // Same candidate from two seeds: add the smaller contribution.
        prev.score += weighted * 0.5;
      }
    }
  }
  return [...totals.values()]
    .sort((a, b) => b.score - a.score || (b.anime.score ?? 0) - (a.anime.score ?? 0))
    .slice(0, limit);
}

function statusPhrase(libraryStatus?: string): string {
  switch (libraryStatus) {
    case "Watching":
      return "are watching";
    case "Completed":
      return "finished";
    case "Plan to Watch":
      return "saved";
    case "On Hold":
      return "paused";
    case "Dropped":
      return "tried";
    default:
      return "liked";
  }
}

export function librarySeedWeight(item: LibraryItem): number {
  return item.status === "Watching" || item.status === "Completed" ? 2 : 1;
}
