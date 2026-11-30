"use client";

import { useEffect, useState } from "react";
import AnimeCard from "@/components/AnimeCard";
import { getTopFiltered, type Anime } from "@/lib/api-client";

// Phase 1 Movies: top anime movies from Jikan — real data, no new backend.
export default function MoviesPage() {
  const [movies, setMovies] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getTopFiltered({ type: "movie", limit: 24 }).then((r) => {
      if (cancelled) return;
      setMovies(r.data);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">Movies / Specials</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">Top anime movies, from Jikan / MyAnimeList data.</p>
      {loading ? (
        <p className="mt-10 text-center text-[#94a3b8]">Loading movies…</p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {movies.map((a, i) => <AnimeCard key={a.mal_id} anime={a} index={i} />)}
        </div>
      )}
    </div>
  );
}
