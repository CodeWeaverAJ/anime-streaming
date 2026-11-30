"use client";

import type { Anime } from "@/lib/jikan";
import { addToLibrary, removeFromLibrary, useLibraryItem } from "@/lib/library";

export default function WatchlistButton({ anime, compact = false }: { anime: Anime; compact?: boolean }) {
  const item = useLibraryItem(anime.mal_id);
  const saved = Boolean(item);

  return (
    <button
      type="button"
      onClick={() =>
        saved ? void removeFromLibrary(anime.mal_id) : void addToLibrary(anime, "Plan to Watch")
      }
      className={`w-full rounded-lg font-semibold transition ${
        compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
      } ${saved ? "bg-[#191d30] text-white hover:bg-zinc-600" : "bg-[#8b5cf6] text-white hover:bg-[#7c3aed]"}`}
    >
      {saved ? `✓ In Library · ${item?.status ?? ""}` : "+ Add to Library"}
    </button>
  );
}
