// Natural-language search — Phase 7.
// Turns a sentence like "sad romance anime with time travel" into Explore
// filters. Keyword matching only — no API key, no LLM. Every word the
// parser understands is reported back as "understood", so the user can
// see exactly what was used and what was ignored.
// Genre ids are Jikan's (see src/lib/jikan.ts / anilist GENRE_IDS).

import type { ExploreFilters } from "./jikan";

export interface ParsedSearch {
  filters: ExploreFilters;
  understood: string[];
  ignored: string[];
}

const GENRE_WORDS: { words: string[]; id: number; label: string }[] = [
  { words: ["action"], id: 1, label: "Action" },
  { words: ["adventure"], id: 2, label: "Adventure" },
  { words: ["comedy", "funny", "humor", "humour"], id: 4, label: "Comedy" },
  { words: ["drama", "dramatic"], id: 8, label: "Drama" },
  { words: ["fantasy"], id: 10, label: "Fantasy" },
  { words: ["horror", "scary", "creepy"], id: 14, label: "Horror" },
  { words: ["mystery", "detective"], id: 7, label: "Mystery" },
  { words: ["romance", "romantic", "love"], id: 22, label: "Romance" },
  { words: ["sci-fi", "scifi", "science fiction", "space"], id: 24, label: "Sci-Fi" },
  { words: ["slice of life", "slice-of-life", "everyday life", "chill", "relaxing", "cozy"], id: 36, label: "Slice of Life" },
  { words: ["sports"], id: 30, label: "Sports" },
  { words: ["supernatural", "ghosts", "demons", "spirits"], id: 37, label: "Supernatural" },
  { words: ["suspense", "thriller", "tense"], id: 41, label: "Suspense" },
  { words: ["psychological", "mind-bending", "mind bending"], id: 40, label: "Psychological" },
  { words: ["historical", "history"], id: 13, label: "Historical" },
  { words: ["military", "war", "soldiers"], id: 38, label: "Military" },
  { words: ["mecha", "robots", "robot"], id: 17, label: "Mecha" },
  { words: ["music", "musical", "idol", "band"], id: 18, label: "Music" },
  { words: ["school", "high school"], id: 23, label: "School" },
  { words: ["isekai", "another world", "reincarnated"], id: 63, label: "Isekai" },
  { words: ["vampire"], id: 32, label: "Vampire" },
  { words: ["martial arts", "fighting"], id: 16, label: "Martial Arts" },
  { words: ["game", "gaming", "esports"], id: 11, label: "Game" },
  { words: ["harem"], id: 35, label: "Harem" },
  { words: ["parody"], id: 19, label: "Parody" },
  { words: ["award winning", "award-winning"], id: 46, label: "Award Winning" },
  { words: ["gourmet", "food", "cooking"], id: 47, label: "Gourmet" },
];

// Moods and themes that map to genres rather than naming them directly.
const MOOD_WORDS: { words: string[]; id: number; label: string }[] = [
  { words: ["sad", "emotional", "cry", "heartbreaking", "tragic"], id: 8, label: "Drama (sad)" },
  { words: ["dark"], id: 41, label: "Suspense (dark)" },
  { words: ["epic", "grand"], id: 1, label: "Action (epic)" },
];

const SEASONS = ["winter", "spring", "summer", "fall"] as const;

const FILLER = new Set([
  "anime", "animes", "show", "shows", "series", "with", "and", "or", "the", "a", "an",
  "of", "for", "me", "i", "want", "wants", "looking", "find", "show", "something",
  "like", "about", "that", "has", "have", "is", "are", "please", "recommend",
  "recommendation", "recommendations", "watch", "good", "best", "top", "great",
  "time", "travel", "traveling", "travelling",
]);

export function parseNaturalSearch(input: string): ParsedSearch {
  const text = input.toLowerCase();
  const understood: string[] = [];
  const genreIds = new Set<number>();
  const filters: ExploreFilters = {};

  // Quoted title: "like 'Frieren'" or 'something like "One Piece"'.
  const quoted = /["']([^"']{2,})["']/.exec(input);
  if (quoted) {
    filters.q = quoted[1].trim();
    understood.push(`Title: “${quoted[1].trim()}”`);
  }

  const has = (phrase: string) => text.includes(phrase);

  for (const g of [...GENRE_WORDS, ...MOOD_WORDS]) {
    for (const w of g.words) {
      if (has(w)) {
        if (!genreIds.has(g.id)) {
          genreIds.add(g.id);
          understood.push(g.label);
        }
        break;
      }
    }
  }

  // "time travel" is not a Jikan genre: it reads as Sci-Fi, and the words
  // are dropped from the ignored list so the user sees it was handled.
  if (has("time travel") || has("time-travel")) {
    if (!genreIds.has(24)) {
      genreIds.add(24);
      understood.push("Sci-Fi (time travel)");
    }
  }

  if (genreIds.size) filters.genreIds = [...genreIds];

  // Type.
  if (/\bmovie\b|\bfilm\b/.test(text)) {
    filters.type = "Movie";
    understood.push("Type: Movie");
  } else if (/\bseries\b|\btv\b/.test(text)) {
    filters.type = "TV";
    understood.push("Type: TV");
  }

  // Status.
  if (has("currently airing") || has("airing now") || /\bairing\b/.test(text)) {
    filters.status = "Airing";
    understood.push("Status: Airing");
  } else if (has("finished") || has("completed")) {
    filters.status = "Finished";
    understood.push("Status: Finished");
  } else if (has("upcoming") || has("coming soon") || has("next season")) {
    filters.status = "Upcoming";
    understood.push("Status: Upcoming");
  }

  // Year and season.
  const yearMatch = /\b(19\d{2}|20[0-2]\d)\b/.exec(text);
  if (yearMatch) {
    filters.year = Number(yearMatch[1]);
    understood.push(`Year: ${filters.year}`);
  }
  for (const s of SEASONS) {
    if (has(s)) {
      filters.season = s;
      understood.push(`Season: ${s}`);
      break;
    }
  }

  // Quality words.
  if (has("highly rated") || has("top rated") || has("best")) {
    filters.minScore = 8;
    understood.push("Highly rated (8+)");
  } else if (has("well rated") || has("good")) {
    filters.minScore = 7;
    understood.push("Well rated (7+)");
  }

  // Sort.
  if (has("newest") || has("latest") || has("recent")) {
    filters.sort = "newest";
    understood.push("Sort: newest");
  } else if (has("most popular") || has("popular")) {
    filters.sort = "popularity";
    understood.push("Sort: most popular");
  }

  // What was ignored: descriptive words left over, minus filler.
  const words = text
    .replace(/["'][^"']*["']/g, " ")
    .split(/[^a-z0-9-]+/)
    .filter(Boolean);
  const known = new Set<string>();
  for (const g of [...GENRE_WORDS, ...MOOD_WORDS]) for (const w of g.words) w.split(" ").forEach((p) => known.add(p));
  for (const w of ["movie", "film", "series", "tv", "airing", "finished", "completed", "upcoming", "newest", "latest", "recent", "popular", "highly", "rated", "top", "well", "winter", "spring", "summer", "fall", "season", "year", "from", "in", "after", "before"]) known.add(w);
  const ignored = [...new Set(words.filter((w) => !FILLER.has(w) && !known.has(w) && !/^\d+$/.test(w)))];

  return { filters, understood, ignored };
}

/** One-line summary of what the parser understood, for the UI. */
export function describeParsed(p: ParsedSearch): string {
  if (!p.understood.length) return "I couldn't pick out any genre, year or type from that — try adding a word like romance, action or 2023.";
  return `Understood: ${p.understood.join(" · ")}${p.ignored.length ? ` — ignored: ${p.ignored.join(", ")}` : ""}`;
}
