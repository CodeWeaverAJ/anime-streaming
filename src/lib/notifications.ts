// Notifications — Phase 8.
// In-app notifications are real: they are generated from the airing
// schedule crossed with the user's library (an episode of something in
// your library airs within the next 24 hours -> a notification), stored
// in localStorage, and shown on /notifications with read/unread state.
// Browser notifications are an opt-in extra via the Notification API:
// they only arrive while the site is open in a tab — there is no push
// server or service worker, so the in-app list is the reliable channel
// and the page says so.

"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getAiringSchedule } from "./api-client";
import { ensureLibraryLoaded, getLibrarySnapshot } from "./library";

export interface AppNotification {
  id: string;
  kind: "airing" | "info";
  title: string;
  body: string;
  href?: string;
  createdAt: number; // ms
  read: boolean;
}

const KEY = "animyra-notifications-v1";
const BROWSER_KEY = "animyra-browser-notify-v1";

let cached: AppNotification[] | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

const EMPTY_NOTIFICATIONS: AppNotification[] = [];

function load(): AppNotification[] {
  if (cached !== null) return cached;
  // Server snapshot must be a stable reference too (same
  // useSyncExternalStore rule as the library store).
  if (typeof window === "undefined") return EMPTY_NOTIFICATIONS;
  try {
    cached = JSON.parse(localStorage.getItem(KEY) ?? "[]") as AppNotification[];
  } catch {
    cached = [];
  }
  return cached;
}

function save(items: AppNotification[]) {
  cached = items;
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // Storage full / private mode — keep in memory only.
  }
  emit();
}

function getSnapshot(): AppNotification[] {
  return load();
}

export function useNotifications(): {
  items: AppNotification[];
  unread: number;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearRead: () => void;
} {
  const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    load();
    emit();
  }, []);
  return {
    items,
    unread: items.filter((i) => !i.read).length,
    markRead: (id) => save(load().map((i) => (i.id === id ? { ...i, read: true } : i))),
    markAllRead: () => save(load().map((i) => ({ ...i, read: true }))),
    clearRead: () => save(load().filter((i) => !i.read)),
  };
}

/** Generate airing alerts for library anime airing in the next 24h. */
export async function refreshNotifications(): Promise<{ added: number; available: boolean }> {
  const [schedule, _] = await Promise.all([
    getAiringSchedule(2),
    ensureLibraryLoaded(),
  ]);
  const library = getLibrarySnapshot();
  if (!schedule.available || !schedule.data.length || !library.length) {
    return { added: 0, available: schedule.available };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const inLibrary = new Map(library.map((i) => [i.mal_id, i]));
  const existing = new Set(load().map((n) => n.id));
  const fresh: AppNotification[] = [];
  for (const e of schedule.data) {
    const item = inLibrary.get(e.mal_id);
    if (!item) continue;
    if (e.airingAt < nowSec - 3600 || e.airingAt > nowSec + 86400) continue;
    const id = `air-${e.mal_id}-${e.airingAt}`;
    if (existing.has(id)) continue;
    const time = new Date(e.airingAt * 1000).toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
    fresh.push({
      id,
      kind: "airing",
      title: `${item.title}${e.episode ? ` — episode ${e.episode}` : ""} airs at ${time}`,
      body: `${item.title} (${item.status}) — new episode ${e.episode ? `#${e.episode} ` : ""}airs today at ${time} in your timezone.`,
      href: `/anime/${e.mal_id}`,
      createdAt: Date.now(),
      read: false,
    });
  }
  if (fresh.length) {
    save([...fresh, ...load()]);
    // Browser alerts for the new ones, if the user opted in.
    if (browserOptedIn() && browserPermission() === "granted") {
      for (const n of fresh) {
        try {
          new Notification("ANIMYRA", { body: n.title });
        } catch {
          // Notification construction failed — in-app list still has it.
        }
      }
    }
  }
  return { added: fresh.length, available: true };
}

// --- Browser Notification API opt-in ---

export function browserSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function browserPermission(): NotificationPermission | "unsupported" {
  if (!browserSupported()) return "unsupported";
  return Notification.permission;
}

export function browserOptedIn(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(BROWSER_KEY) === "1";
  } catch {
    return false;
  }
}

export async function enableBrowserNotifications(): Promise<NotificationPermission | "unsupported"> {
  if (!browserSupported()) return "unsupported";
  const result = await Notification.requestPermission();
  try {
    localStorage.setItem(BROWSER_KEY, result === "granted" ? "1" : "0");
  } catch {
    // Ignore storage errors.
  }
  emit();
  return result;
}

export function disableBrowserNotifications() {
  try {
    localStorage.setItem(BROWSER_KEY, "0");
  } catch {
    // Ignore storage errors.
  }
  emit();
}
