// Watchlist — legacy localStorage list, kept for backwards compatibility.
// The real library lives in src/lib/library.ts (Supabase user_library
// table when signed in, localStorage "anime-library-v2" when signed out),
// which keeps this key in sync on local writes. New code should use
// src/lib/library.ts, not this module.

import type { Anime } from "./jikan";

export interface WatchlistItem {
  mal_id: number;
  title: string;
  image_url: string;
  score?: number | null;
}

const KEY = "anime-watchlist-v1";

export function getWatchlist(): WatchlistItem[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as WatchlistItem[];
  } catch {
    return [];
  }
}

export function isInWatchlist(malId: number): boolean {
  return getWatchlist().some((i) => i.mal_id === malId);
}

export function toggleWatchlist(anime: Anime): boolean {
  const list = getWatchlist();
  const exists = list.some((i) => i.mal_id === anime.mal_id);
  const next = exists
    ? list.filter((i) => i.mal_id !== anime.mal_id)
    : [
        ...list,
        {
          mal_id: anime.mal_id,
          title: anime.title_english ?? anime.title,
          image_url: anime.images.jpg.image_url,
          score: anime.score,
        },
      ];
  localStorage.setItem(KEY, JSON.stringify(next));
  // Let other components (navbar count, watchlist page) re-render.
  window.dispatchEvent(new Event("watchlist-changed"));
  return !exists;
}
