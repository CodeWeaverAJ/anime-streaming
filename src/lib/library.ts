// My Library — Phase 4 (accounts + DB-backed library).
// One store for every library read/write in the app:
//   - Signed in (Supabase Auth): rows in the `user_library` table
//     (see supabase/user-library.sql), protected by RLS — a user only
//     ever sees their own rows.
//   - Signed out / Supabase not configured: localStorage, exactly like
//     the old watchlist, so the app never breaks without an account.
// The store is module-level with subscribers, so dozens of
// WatchlistButtons on one page share a single load instead of each
// firing its own query. Components use useLibrary() / useLibraryItem().
// On first sign-in the local library is merged into the database once
// (items missing from the DB are added, nothing is overwritten).
// Legacy localStorage key "anime-watchlist-v1" is kept in sync on local
// writes so older readers (homepage Continue Watching) keep working.

"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Anime } from "./jikan";
import { supabase } from "./supabase";
import { getWatchlist } from "./watchlist";

export type LibraryStatus =
  | "Watching"
  | "Completed"
  | "Plan to Watch"
  | "On Hold"
  | "Dropped";

export const LIBRARY_STATUSES: LibraryStatus[] = [
  "Watching",
  "Completed",
  "Plan to Watch",
  "On Hold",
  "Dropped",
];

export interface LibraryItem {
  mal_id: number;
  title: string;
  image_url: string;
  score?: number | null;
  total_episodes?: number | null;
  status: LibraryStatus;
  progress: number;
  is_favorite: boolean;
}

const LOCAL_KEY = "anime-library-v2";
const LEGACY_KEY = "anime-watchlist-v1";

// --- module-level store ---

let cached: LibraryItem[] | null = null;
let cachedUserId: string | null | undefined = undefined; // undefined = not loaded yet
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
  if (typeof window !== "undefined") window.dispatchEvent(new Event("library-changed"));
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getSnapshot(): LibraryItem[] {
  // Must return a STABLE reference while unloaded: a fresh `[]` on
  // every call makes useSyncExternalStore think the snapshot changed
  // on every render, which React turns into an infinite update loop
  // (error #185) the moment anything re-renders — e.g. the hero
  // auto-advance tick — before the library finishes loading.
  return cached ?? EMPTY_ITEMS;
}

const EMPTY_ITEMS: LibraryItem[] = [];

// --- local storage ---

function loadLocal(): LibraryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) return JSON.parse(raw) as LibraryItem[];
  } catch {
    // Corrupt JSON -> fall through to the legacy seed below.
  }
  // First run: seed from the old watchlist (all "Plan to Watch").
  const legacy = getWatchlist();
  const seeded: LibraryItem[] = legacy.map((w) => ({
    mal_id: w.mal_id,
    title: w.title,
    image_url: w.image_url,
    score: w.score ?? null,
    total_episodes: null,
    status: "Plan to Watch" as LibraryStatus,
    progress: 0,
    is_favorite: false,
  }));
  if (seeded.length) saveLocal(seeded);
  return seeded;
}

function saveLocal(items: LibraryItem[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(items));
    // Keep the legacy watchlist key in sync for older readers.
    localStorage.setItem(
      LEGACY_KEY,
      JSON.stringify(
        items.map((i) => ({ mal_id: i.mal_id, title: i.title, image_url: i.image_url, score: i.score ?? null })),
      ),
    );
  } catch {
    // Storage full / private mode — library just stays in memory.
  }
}

// --- Supabase ---

interface DbRow {
  mal_id: number;
  title: string;
  image_url: string;
  score: number | null;
  total_episodes: number | null;
  status: LibraryStatus;
  progress: number;
  is_favorite: boolean;
}

function rowToItem(r: DbRow): LibraryItem {
  return {
    mal_id: r.mal_id,
    title: r.title,
    image_url: r.image_url,
    score: r.score,
    total_episodes: r.total_episodes,
    status: r.status,
    progress: r.progress,
    is_favorite: r.is_favorite,
  };
}

async function loadFromDb(userId: string): Promise<LibraryItem[]> {
  if (!supabase) return loadLocal();
  const { data, error } = await supabase
    .from("user_library")
    .select("mal_id,title,image_url,score,total_episodes,status,progress,is_favorite")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error || !data) return [];
  return (data as DbRow[]).map(rowToItem);
}

async function upsertToDb(userId: string, item: LibraryItem): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from("user_library").upsert(
    {
      user_id: userId,
      mal_id: item.mal_id,
      title: item.title,
      image_url: item.image_url,
      score: item.score ?? null,
      total_episodes: item.total_episodes ?? null,
      status: item.status,
      progress: item.progress,
      is_favorite: item.is_favorite,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,mal_id" },
  );
  return !error;
}

async function deleteFromDb(userId: string, malId: number): Promise<void> {
  if (!supabase) return;
  await supabase.from("user_library").delete().eq("user_id", userId).eq("mal_id", malId);
}

async function currentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

// --- loading ---

export function ensureLibraryLoaded(): Promise<void> {
  if (cached !== null) return Promise.resolve();
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const userId = await currentUserId();
    cachedUserId = userId;
    if (userId) {
      const dbItems = await loadFromDb(userId);
      // One-time merge: local items missing from the DB are added.
      const mergeFlag = `animyra-merged-${userId}`;
      if (typeof window !== "undefined" && !sessionStorage.getItem(mergeFlag)) {
        const local = loadLocal();
        const inDb = new Set(dbItems.map((i) => i.mal_id));
        for (const item of local) {
          if (!inDb.has(item.mal_id)) {
            if (await upsertToDb(userId, item)) dbItems.push(item);
          }
        }
        sessionStorage.setItem(mergeFlag, "1");
      }
      cached = dbItems;
    } else {
      cached = loadLocal();
    }
    emit();
  })().finally(() => {
    loadPromise = null;
  });
  return loadPromise;
}

// Reload when the auth state changes (sign-in / sign-out / new account).
if (typeof window !== "undefined" && supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    const nextUserId = session?.user.id ?? null;
    if (nextUserId !== cachedUserId) {
      cached = null;
      cachedUserId = undefined;
      void ensureLibraryLoaded();
    }
  });
}

// --- React hooks ---

// Synchronous read of whatever the store currently holds (empty until
// ensureLibraryLoaded() resolves). Used by the notifications refresh.
export function getLibrarySnapshot(): LibraryItem[] {
  return cached ?? [];
}

export function useLibrary(): {
  items: LibraryItem[];
  loading: boolean;
  signedIn: boolean;
} {
  const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    void ensureLibraryLoaded();
  }, []);
  return { items, loading: cached === null, signedIn: cachedUserId != null };
}

export function useLibraryItem(malId: number): LibraryItem | undefined {
  const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    void ensureLibraryLoaded();
  }, []);
  return items.find((i) => i.mal_id === malId);
}

// --- mutations (work in both modes) ---

export function itemFromAnime(anime: Anime, status: LibraryStatus = "Plan to Watch"): LibraryItem {
  return {
    mal_id: anime.mal_id,
    title: anime.title_english ?? anime.title,
    image_url: anime.images.jpg.image_url,
    score: anime.score ?? null,
    total_episodes: anime.episodes ?? null,
    status,
    progress: 0,
    is_favorite: false,
  };
}

async function persist(items: LibraryItem[]) {
  cached = items;
  if (cachedUserId) {
    // DB mode: mutations already wrote the single changed row; just emit.
  } else {
    saveLocal(items);
  }
  emit();
}

export async function addToLibrary(anime: Anime, status: LibraryStatus = "Plan to Watch"): Promise<void> {
  await ensureLibraryLoaded();
  const items = [...(cached ?? [])];
  const existing = items.find((i) => i.mal_id === anime.mal_id);
  if (existing) {
    existing.status = status;
    if (cachedUserId) await upsertToDb(cachedUserId, existing);
  } else {
    const item = itemFromAnime(anime, status);
    items.unshift(item);
    if (cachedUserId) await upsertToDb(cachedUserId, item);
  }
  await persist(items);
}

export async function removeFromLibrary(malId: number): Promise<void> {
  await ensureLibraryLoaded();
  if (cachedUserId) await deleteFromDb(cachedUserId, malId);
  await persist((cached ?? []).filter((i) => i.mal_id !== malId));
}

export async function setLibraryStatus(malId: number, status: LibraryStatus): Promise<void> {
  await ensureLibraryLoaded();
  const items = [...(cached ?? [])];
  const item = items.find((i) => i.mal_id === malId);
  if (!item) return;
  item.status = status;
  if (status === "Completed" && item.total_episodes) item.progress = item.total_episodes;
  if (cachedUserId) await upsertToDb(cachedUserId, item);
  await persist(items);
}

export async function setLibraryProgress(malId: number, progress: number): Promise<void> {
  await ensureLibraryLoaded();
  const items = [...(cached ?? [])];
  const item = items.find((i) => i.mal_id === malId);
  if (!item) return;
  const max = item.total_episodes ?? undefined;
  item.progress = Math.max(0, max ? Math.min(progress, max) : progress);
  if (item.progress > 0 && item.status === "Plan to Watch") item.status = "Watching";
  if (max && item.progress >= max) item.status = "Completed";
  if (cachedUserId) await upsertToDb(cachedUserId, item);
  await persist(items);
}

export async function toggleLibraryFavorite(malId: number): Promise<void> {
  await ensureLibraryLoaded();
  const items = [...(cached ?? [])];
  const item = items.find((i) => i.mal_id === malId);
  if (!item) return;
  item.is_favorite = !item.is_favorite;
  if (cachedUserId) await upsertToDb(cachedUserId, item);
  await persist(items);
}
