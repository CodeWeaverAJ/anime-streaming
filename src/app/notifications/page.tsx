// Notifications — Phase 8: real in-app alerts generated from the airing
// schedule crossed with the user's library, plus browser Notification
// API opt-in (works only while the site is open — no push server).
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  browserOptedIn,
  browserPermission,
  browserSupported,
  disableBrowserNotifications,
  enableBrowserNotifications,
  refreshNotifications,
  useNotifications,
} from "@/lib/notifications";
import { useLibrary } from "@/lib/library";

export default function NotificationsPage() {
  const { items, unread, markRead, markAllRead, clearRead } = useNotifications();
  const { items: library } = useLibrary();
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [browserState, setBrowserState] = useState<{ supported: boolean; permission: string; optedIn: boolean }>({
    supported: false,
    permission: "default",
    optedIn: false,
  });

  const checkNow = async () => {
    setChecking(true);
    setStatus(null);
    const r = await refreshNotifications();
    setChecking(false);
    setStatus(
      !r.available
        ? "The schedule is unreachable right now — no new alerts could be checked."
        : r.added > 0
          ? `${r.added} new alert${r.added > 1 ? "s" : ""} — episodes of your library airing in the next 24 hours.`
          : "Checked — nothing in your library airs in the next 24 hours.",
    );
  };

  useEffect(() => {
    setBrowserState({
      supported: browserSupported(),
      permission: browserPermission(),
      optedIn: browserOptedIn(),
    });
    void checkNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleBrowser = async () => {
    if (browserState.optedIn) {
      disableBrowserNotifications();
      setBrowserState((s) => ({ ...s, optedIn: false }));
    } else {
      const result = await enableBrowserNotifications();
      setBrowserState((s) => ({
        ...s,
        permission: result,
        optedIn: result === "granted",
      }));
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">Notifications</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">
        Alerts when an episode of something in your library airs in the next 24 hours.
        {library.length === 0
          ? " Your library is empty — add anime to it and alerts will appear here."
          : ` Watching ${library.length} title${library.length > 1 ? "s" : ""} in your library.`}
      </p>

      <div className="mt-6 rounded-xl border border-[#25283a] bg-[#111321] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void checkNow()}
            disabled={checking}
            className="rounded-lg bg-[#8b5cf6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7c3aed] disabled:opacity-50"
          >
            {checking ? "Checking…" : "Check now"}
          </button>
          <button
            type="button"
            onClick={markAllRead}
            disabled={unread === 0}
            className="rounded-lg bg-[#191d30] px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            Mark all read
          </button>
          <button
            type="button"
            onClick={clearRead}
            className="rounded-lg bg-[#191d30] px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700"
          >
            Clear read
          </button>
        </div>
        {status && <p className="mt-3 text-sm text-zinc-300">{status}</p>}
        <div className="mt-4 border-t border-[#25283a] pt-4">
          <p className="text-sm font-semibold text-white">Browser alerts</p>
          {!browserState.supported ? (
            <p className="mt-1 text-sm text-[#94a3b8]">This browser does not support notifications.</p>
          ) : browserState.permission === "denied" ? (
            <p className="mt-1 text-sm text-[#94a3b8]">
              Notifications are blocked for this site in your browser settings — unblock them there to enable alerts.
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm text-[#94a3b8]">
                {browserState.optedIn
                  ? "On — new airing alerts will also pop up in your browser while this site is open in a tab."
                  : "Off — turn on to also get a browser pop-up for new alerts."}{" "}
                There is no push server, so alerts only arrive while the site is open.
              </p>
              <button
                type="button"
                onClick={() => void toggleBrowser()}
                className="mt-2 rounded-lg bg-[#191d30] px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700"
              >
                {browserState.optedIn ? "Turn browser alerts off" : "Turn browser alerts on"}
              </button>
            </>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#25283a] bg-[#111321] p-8 text-center">
          <p className="text-zinc-300">No notifications yet.</p>
          <p className="mt-2 text-sm text-[#94a3b8]">
            When an episode of an anime in your library is about to air, it will show up here.
          </p>
          <Link href="/watchlist" className="mt-4 inline-block rounded-lg bg-[#8b5cf6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7c3aed]">
            Open My Library →
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((n) => (
            <li
              key={n.id}
              className={`rounded-xl border p-4 ${n.read ? "border-[#25283a] bg-[#111321]" : "border-violet-500/60 bg-[#8b5cf6]/10"}`}
            >
              <button
                type="button"
                onClick={() => markRead(n.id)}
                className="block w-full text-left"
                aria-label={n.read ? n.title : `Mark as read: ${n.title}`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="text-sm font-semibold text-white">{n.title}</span>
                  {!n.read && <span className="shrink-0 rounded-full bg-[#8b5cf6] px-2 py-0.5 text-[11px] font-bold text-white">NEW</span>}
                </span>
                <span className="mt-1 block text-sm text-[#94a3b8]">{n.body}</span>
                <span className="mt-1 block text-xs text-[#94a3b8]">
                  {new Date(n.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </span>
              </button>
              {n.href && (
                <Link href={n.href} className="mt-2 inline-block text-sm text-[#22d3ee] hover:text-white">
                  View anime →
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
