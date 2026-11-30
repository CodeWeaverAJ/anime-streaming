// Session cache of anime the user has already seen in a list.
// Purpose: tapping a card must never show "Anime not found" just because
// the detail lookup failed that second (AniList rate-limit, a bad by-id
// query, or a network blip). Every list getter stores the anime it
// returned here; the detail page / getAnimeById can then show the exact
// card the user just tapped, even if both live APIs fail on the retry.
// sessionStorage: per-tab, cleared when the tab closes, no personal data.
// Type-only import from jikan.ts — erased at compile time, so no runtime
// import cycle (jikan.ts and anilist.ts both import this file).

import type { Anime } from "./jikan";

const KEY = "animyra-anime-cache-v1";
const MAX_ENTRIES = 200;

function readCache(): Record<string, Anime> {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return {};
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Anime>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function rememberAnimeList(list: Anime[]): void {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return;
    if (!list.length) return;
    const cache = readCache();
    for (const a of list) {
      if (a && Number.isFinite(a.mal_id)) cache[String(a.mal_id)] = a;
    }
    const keys = Object.keys(cache);
    if (keys.length > MAX_ENTRIES) {
      for (const k of keys.slice(0, keys.length - MAX_ENTRIES)) delete cache[k];
    }
    window.sessionStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Cache is a nicety — never break the page if storage is unavailable.
  }
}

export function rememberAnime(a: Anime | null | undefined): void {
  if (a) rememberAnimeList([a]);
}

export function loadCachedAnime(id: string): Anime | null {
  return readCache()[id] ?? null;
}
