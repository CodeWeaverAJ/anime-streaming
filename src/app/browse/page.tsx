"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import AnimeCard from "@/components/AnimeCard";
import { getGenres, searchAnime, type Anime, type AnimeGenre } from "@/lib/jikan";

function BrowseInner() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(initialQ);
  const [genreId, setGenreId] = useState<number | undefined>(undefined);
  const [genres, setGenres] = useState<AnimeGenre[]>([]);
  const [results, setResults] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromMock, setFromMock] = useState(false);

  const runSearch = useCallback(async (q: string, g?: number) => {
    setLoading(true);
    const r = await searchAnime(q, g);
    setResults(r.data);
    setFromMock(r.fromMock);
    setLoading(false);
  }, []);

  useEffect(() => {
    getGenres().then(setGenres).catch(() => setGenres([]));
  }, []);

  useEffect(() => {
    runSearch(initialQ, genreId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQ]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">Explore Anime</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">Search powered by Jikan and AniList.</p>

      <form
        className="mt-6 flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          runSearch(query, genreId);
        }}
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title…"
          aria-label="Search by title"
          className="flex-1 rounded-lg border border-[#25283a] bg-[#111321] px-3 py-2.5 text-sm text-white placeholder-[#94a3b8] outline-none focus:border-[#8b5cf6]"
        />
        <select
          value={genreId ?? ""}
          onChange={(e) => {
            const v = e.target.value ? Number(e.target.value) : undefined;
            setGenreId(v);
            runSearch(query, v);
          }}
          aria-label="Filter by genre"
          className="rounded-lg border border-[#25283a] bg-[#111321] px-3 py-2.5 text-sm text-white outline-none"
        >
          <option value="">All genres</option>
          {genres.map((g) => (
            <option key={g.mal_id} value={g.mal_id}>{g.name}</option>
          ))}
        </select>
        <button type="submit" className="rounded-lg bg-[#8b5cf6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7c3aed]">
          Search
        </button>
      </form>

      {fromMock && (
        <p className="mt-4 rounded-lg border border-amber-900 bg-amber-950 px-3 py-2 text-xs text-amber-200">
          Jikan and AniList are both unreachable right now — showing built-in sample data.
        </p>
      )}

      {loading ? (
        <p className="mt-10 text-center text-[#94a3b8]">Searching…</p>
      ) : results.length === 0 ? (
        <p className="mt-10 text-center text-[#94a3b8]">No anime found. Try a different title or genre.</p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {results.map((a, i) => (
            <AnimeCard key={a.mal_id} anime={a} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<p className="mt-10 text-center text-[#94a3b8]">Loading…</p>}>
      <BrowseInner />
    </Suspense>
  );
}
