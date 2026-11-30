"use client";

import { useEffect, useState } from "react";
import type { Anime } from "@/lib/jikan";
import { isInWatchlist, toggleWatchlist } from "@/lib/watchlist";

export default function WatchlistButton({ anime, compact = false }: { anime: Anime; compact?: boolean }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(isInWatchlist(anime.mal_id));
    const onChange = () => setSaved(isInWatchlist(anime.mal_id));
    window.addEventListener("watchlist-changed", onChange);
    return () => window.removeEventListener("watchlist-changed", onChange);
  }, [anime.mal_id]);

  return (
    <button
      type="button"
      onClick={() => setSaved(toggleWatchlist(anime))}
      className={`w-full rounded-lg font-semibold transition ${
        compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
      } ${saved ? "bg-zinc-700 text-white hover:bg-zinc-600" : "bg-violet-600 text-white hover:bg-violet-500"}`}
    >
      {saved ? "✓ In Watchlist" : "+ Add to Watchlist"}
    </button>
  );
}
