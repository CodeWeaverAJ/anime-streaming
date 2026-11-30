"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getWatchlist, type WatchlistItem } from "@/lib/watchlist";
import { isSupabaseConfigured } from "@/lib/supabase";

export default function WatchlistPage() {
  const [items, setItems] = useState<WatchlistItem[]>([]);

  useEffect(() => {
    const load = () => setItems(getWatchlist());
    load();
    window.addEventListener("watchlist-changed", load);
    return () => window.removeEventListener("watchlist-changed", load);
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">My Watchlist</h1>
      <p className="mt-1 text-sm text-zinc-400">
        {isSupabaseConfigured
          ? "Supabase is configured — cloud sync is the next step (see README.md)."
          : "Stored in your browser (localStorage) for now. Add Supabase keys in .env.local to enable cloud sync — see README.md."}
      </p>
      {items.length === 0 ? (
        <div className="mt-10 rounded-xl border border-zinc-800 bg-zinc-900 p-8 text-center">
          <p className="text-zinc-300">Your watchlist is empty.</p>
          <Link href="/browse" className="mt-4 inline-block rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500">
            Browse anime →
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {items.map((item) => (
            <Link key={item.mal_id} href={`/anime/${item.mal_id}`} className="group overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 hover:border-violet-500/60">
              <div className="aspect-[3/4] overflow-hidden bg-zinc-800">
                <img src={item.image_url} alt={item.title} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
              </div>
              <div className="p-3">
                <h3 className="line-clamp-2 min-h-10 text-sm font-semibold text-white">{item.title}</h3>
                {item.score != null && <p className="mt-1 text-xs text-amber-300">★ {item.score.toFixed(2)}</p>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
