"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  LIBRARY_STATUSES,
  removeFromLibrary,
  setLibraryStatus,
  toggleLibraryFavorite,
  useLibrary,
  type LibraryItem,
  type LibraryStatus,
} from "@/lib/library";

type Tab = "All" | LibraryStatus | "Favourites";

function LibraryCard({ item }: { item: LibraryItem }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#25283a] bg-[#111321]">
      <Link href={`/anime/${item.mal_id}`} className="group block">
        <div className="aspect-[3/4] overflow-hidden bg-[#191d30]">
          <img
            src={item.image_url}
            alt={item.title}
            loading="lazy"
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        </div>
        <div className="p-3">
          <h3 className="line-clamp-2 min-h-10 text-sm font-semibold text-white group-hover:text-violet-300">
            {item.title}
          </h3>
          <p className="mt-1 text-xs text-[#94a3b8]">
            {item.score != null ? `★ ${item.score.toFixed(2)} · ` : ""}
            {item.progress}
            {item.total_episodes ? `/${item.total_episodes}` : ""} ep
          </p>
        </div>
      </Link>
      <div className="flex items-center gap-2 border-t border-[#25283a] p-2">
        <select
          value={item.status}
          aria-label={`Status for ${item.title}`}
          onChange={(e) => void setLibraryStatus(item.mal_id, e.target.value as LibraryStatus)}
          className="min-w-0 flex-1 rounded-lg border border-[#25283a] bg-[#191d30] px-2 py-1.5 text-xs text-white outline-none"
        >
          {LIBRARY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label={item.is_favorite ? `Remove ${item.title} from favourites` : `Add ${item.title} to favourites`}
          onClick={() => void toggleLibraryFavorite(item.mal_id)}
          className={`rounded-lg px-2 py-1.5 text-sm ${item.is_favorite ? "text-amber-300" : "text-zinc-400 hover:text-amber-300"}`}
        >
          {item.is_favorite ? "★" : "☆"}
        </button>
        <button
          type="button"
          aria-label={`Remove ${item.title} from library`}
          onClick={() => void removeFromLibrary(item.mal_id)}
          className="rounded-lg px-2 py-1.5 text-sm text-zinc-400 hover:text-red-300"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

export default function WatchlistPage() {
  const { items, loading, signedIn } = useLibrary();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("All");

  const counts = useMemo(() => {
    const c: Record<Tab, number> = {
      All: items.length,
      Watching: 0,
      Completed: 0,
      "Plan to Watch": 0,
      "On Hold": 0,
      Dropped: 0,
      Favourites: 0,
    };
    for (const i of items) {
      c[i.status]++;
      if (i.is_favorite) c.Favourites++;
    }
    return c;
  }, [items]);

  const shown = useMemo(() => {
    if (tab === "All") return items;
    if (tab === "Favourites") return items.filter((i) => i.is_favorite);
    return items.filter((i) => i.status === tab);
  }, [items, tab]);

  const tabs: Tab[] = ["All", ...LIBRARY_STATUSES, "Favourites"];

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">My Library</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">
        {signedIn
          ? `Synced to your account (${user?.email ?? ""}) — statuses, progress and favourites are saved in Supabase.`
          : "Stored in this browser for now. Sign in on your Profile page to sync your library to your account."}
      </p>

      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Library filters">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              tab === t ? "bg-[#8b5cf6] text-white" : "bg-[#111321] text-zinc-300 hover:bg-[#191d30]"
            }`}
          >
            {t} <span className="ml-1 text-xs opacity-80">({counts[t]})</span>
          </button>
        ))}
      </div>

      {loading ? (
        <p className="mt-10 text-center text-[#94a3b8]">Loading your library…</p>
      ) : items.length === 0 ? (
        <div className="mt-10 rounded-xl border border-[#25283a] bg-[#111321] p-8 text-center">
          <p className="text-zinc-300">Your library is empty.</p>
          <Link
            href="/browse"
            className="mt-4 inline-block rounded-lg bg-[#8b5cf6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7c3aed]"
          >
            Explore anime →
          </Link>
        </div>
      ) : shown.length === 0 ? (
        <p className="mt-10 text-center text-[#94a3b8]">Nothing in {tab} yet.</p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {shown.map((item) => (
            <LibraryCard key={item.mal_id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
