"use client";

import { useEffect, useState } from "react";
import AnimeCard from "@/components/AnimeCard";
import { getTopFiltered, getUpcoming, type Anime } from "@/lib/api-client";

// Phase 1 Schedule: real currently-airing + upcoming lists from Jikan.
// Countdown timers and notifications are a later phase — shown as coming soon.
export default function SchedulePage() {
  const [airing, setAiring] = useState<Anime[]>([]);
  const [upcoming, setUpcoming] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [a, u] = await Promise.all([
        getTopFiltered({ filter: "airing", limit: 12 }),
        getUpcoming(12),
      ]);
      if (cancelled) return;
      setAiring(a.data);
      setUpcoming(u.data);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">Airing Schedule</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">Currently airing and upcoming anime, from Jikan. Countdown timers and new-episode notifications are coming in a later phase.</p>
      {loading ? (
        <p className="mt-10 text-center text-[#94a3b8]">Loading schedule…</p>
      ) : (
        <>
          <h2 className="mb-4 mt-10 text-2xl font-bold text-white">Currently Airing</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {airing.map((a, i) => <AnimeCard key={a.mal_id} anime={a} index={i} />)}
          </div>
          <h2 className="mb-4 mt-10 text-2xl font-bold text-white">Upcoming</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {upcoming.map((a, i) => <AnimeCard key={a.mal_id} anime={a} index={i} />)}
          </div>
        </>
      )}
    </div>
  );
}
