"use client";

import { useEffect, useState } from "react";
import AnimeCard from "@/components/AnimeCard";
import { getAnimeById, getTopAnime, type Anime } from "@/lib/api-client";
import { useLibrary } from "@/lib/library";
import { recommendSimilar } from "@/lib/recommendations";

// Phase 1 AI Discovery: genre-similarity recommendations (the existing AI
// stub) seeded from the user's library. Natural-language search and an AI
// chatbot are later phases — shown as coming soon, not built here.
export default function AiPage() {
  const [recommended, setRecommended] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(true);
  const [personal, setPersonal] = useState(false);
  const { items: library } = useLibrary();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const t = await getTopAnime(24);
      const wl = library;
      const seed = wl.length
        ? (await getAnimeById(String(wl[0].mal_id))).data ?? t.data[0]
        : t.data[0];
      if (cancelled) return;
      if (seed) setRecommended(recommendSimilar(seed, t.data, 12));
      setPersonal(wl.length > 0);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [library]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">AI Discovery</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">
        {personal
          ? "Recommended from your library, by shared genres."
          : "Recommended from top-rated anime — add anime to your library for personal picks."}{" "}
        Natural-language search (“sad romance anime with time travel”) and an AI chatbot are coming in a later phase.
      </p>
      {loading ? (
        <p className="mt-10 text-center text-[#94a3b8]">Finding recommendations…</p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {recommended.map((a, i) => <AnimeCard key={a.mal_id} anime={a} index={i} />)}
        </div>
      )}
    </div>
  );
}
