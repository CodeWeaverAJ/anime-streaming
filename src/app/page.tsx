"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import AnimeCard from "@/components/AnimeCard";
import { getSeasonNow, getTopAnime, type Anime } from "@/lib/jikan";

export default function Home() {
  const [top, setTop] = useState<Anime[]>([]);
  const [season, setSeason] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromMock, setFromMock] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [t, s] = await Promise.all([getTopAnime(18), getSeasonNow(6)]);
      if (cancelled) return;
      setTop(t.data);
      setSeason(s.data);
      setFromMock(t.fromMock || s.fromMock);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const hero = season[0] ?? top[0];

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      {/* Hero */}
      {hero && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mt-6 flex flex-col gap-6 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 p-6 sm:flex-row"
        >
          <img
            src={hero.images.jpg.image_url}
            alt={hero.title}
            className="h-64 w-44 shrink-0 rounded-xl object-cover"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-violet-400">
              {season.length ? "Trending this season" : "Top rated"}
            </p>
            <h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">
              {hero.title_english ?? hero.title}
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              {hero.score != null && <>★ {hero.score.toFixed(2)} · </>}
              {hero.year ?? ""} · {hero.episodes ? `${hero.episodes} episodes` : "—"} ·{" "}
              {(hero.genres ?? []).map((g) => g.name).join(", ")}
            </p>
            <p className="mt-3 line-clamp-4 max-w-2xl text-sm leading-relaxed text-zinc-300">
              {hero.synopsis ?? "No synopsis available."}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href={`/watch/${hero.mal_id}`}
                className="rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
              >
                ▶ Watch demo
              </Link>
              <Link
                href={`/anime/${hero.mal_id}`}
                className="rounded-lg border border-zinc-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
              >
                Details
              </Link>
              <Link href="/browse" className="rounded-lg px-3 py-2.5 text-sm font-semibold text-violet-300 hover:text-violet-200">
                Browse all →
              </Link>
            </div>
          </div>
        </motion.section>
      )}

      {fromMock && (
        <p className="mt-4 rounded-lg border border-amber-900 bg-amber-950 px-3 py-2 text-xs text-amber-200">
          Jikan API is unreachable from this browser right now (it rate-limits / blocks some
          networks) — showing built-in sample data. The page still works; retry later for live data.
        </p>
      )}

      {loading ? (
        <p className="mt-10 text-center text-zinc-400">Loading anime from Jikan…</p>
      ) : (
        <>
          <section className="mt-10">
            <div className="mb-4 flex items-end justify-between">
              <h2 className="text-2xl font-bold text-white">Top Anime</h2>
              <Link href="/browse" className="text-sm text-violet-300 hover:text-violet-200">Browse all →</Link>
            </div>
            {top.length === 0 ? (
              <p className="text-zinc-400">No results — Jikan may be rate-limiting. Try again in a minute.</p>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {top.map((a, i) => (
                  <AnimeCard key={a.mal_id} anime={a} index={i} />
                ))}
              </div>
            )}
          </section>

          {season.length > 1 && (
            <section className="mt-10">
              <h2 className="mb-4 text-2xl font-bold text-white">This Season</h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {season.slice(1).map((a, i) => (
                  <AnimeCard key={a.mal_id} anime={a} index={i} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
