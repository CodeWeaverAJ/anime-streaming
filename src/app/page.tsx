"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import AnimeCard from "@/components/AnimeCard";
import { getAnimeById, getSeasonNow, getTopAnime, getTopFiltered, getUpcoming, type Anime } from "@/lib/jikan";
import { getWatchlist, type WatchlistItem } from "@/lib/watchlist";
import { recommendSimilar } from "@/lib/recommendations";

function Row({ id, title, subtitle, items, href }: { id?: string; title: string; subtitle?: string; items: Anime[]; href?: string }) {
  if (!items.length) return null;
  return (
    <section id={id} className="mt-10">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white">{title}</h2>
          {subtitle && <p className="mt-1 text-xs text-[#94a3b8]">{subtitle}</p>}
        </div>
        {href && <Link href={href} className="text-sm text-[#22d3ee] hover:text-white">Browse all →</Link>}
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {items.map((a, i) => (
          <AnimeCard key={a.mal_id} anime={a} index={i} />
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const [top, setTop] = useState<Anime[]>([]);
  const [season, setSeason] = useState<Anime[]>([]);
  const [airing, setAiring] = useState<Anime[]>([]);
  const [movies, setMovies] = useState<Anime[]>([]);
  const [upcoming, setUpcoming] = useState<Anime[]>([]);
  const [recommended, setRecommended] = useState<Anime[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromMock, setFromMock] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [t, s, a, m, u] = await Promise.all([
        getTopAnime(18),
        getSeasonNow(12),
        getTopFiltered({ filter: "airing", limit: 12 }),
        getTopFiltered({ type: "movie", limit: 12 }),
        getUpcoming(12),
      ]);
      if (cancelled) return;
      setTop(t.data);
      setSeason(s.data);
      setAiring(a.data);
      setMovies(m.data);
      setUpcoming(u.data);
      setFromMock(t.fromMock || s.fromMock || a.fromMock || m.fromMock || u.fromMock);
      // Recommended For You: seed from the first watchlist item if there is
      // one, otherwise from the top-rated anime (genre similarity, AI stub).
      const wl = getWatchlist();
      setWatchlist(wl);
      const seed = wl.length
        ? (await getAnimeById(String(wl[0].mal_id))).data ?? t.data[0]
        : t.data[0];
      if (seed) setRecommended(recommendSimilar(seed, t.data, 6));
      setLoading(false);
    })();
    const onWl = () => setWatchlist(getWatchlist());
    window.addEventListener("watchlist-changed", onWl);
    return () => {
      cancelled = true;
      window.removeEventListener("watchlist-changed", onWl);
    };
  }, []);

  const heroes = (season.length ? season : top).slice(0, 5);
  const hero = heroes[heroIndex % Math.max(heroes.length, 1)];

  useEffect(() => {
    if (heroes.length < 2) return;
    const timer = setInterval(() => setHeroIndex((i) => (i + 1) % heroes.length), 6000);
    return () => clearInterval(timer);
  }, [heroes.length]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      {/* Cinematic hero carousel */}
      {hero && (
        <section className="relative mt-6 overflow-hidden rounded-2xl border border-[#25283a] bg-[#111321]">
          <AnimatePresence mode="wait">
            <motion.div
              key={hero.mal_id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
              className="relative min-h-[420px] sm:min-h-[480px]"
            >
              <img
                src={hero.images.jpg.large_image_url ?? hero.images.jpg.image_url}
                alt={hero.title}
                className="absolute inset-0 h-full w-full object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#080910] via-[#080910]/70 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#080910]/90 via-[#080910]/40 to-transparent" />
              <div className="relative flex min-h-[420px] flex-col justify-end p-6 sm:min-h-[480px] sm:p-10">
                <p className="text-xs font-bold uppercase tracking-widest text-[#22d3ee]">
                  ANIMYRA Originals · Trending this season
                </p>
                <h1 className="mt-2 max-w-2xl text-3xl font-extrabold text-white sm:text-5xl">
                  {hero.title_english ?? hero.title}
                </h1>
                <p className="mt-2 text-sm text-[#f8fafc]">
                  {hero.score != null && <>★ {hero.score.toFixed(2)} · </>}
                  {hero.year ?? ""} · {hero.episodes ? `${hero.episodes} episodes` : "—"} ·{" "}
                  {(hero.genres ?? []).map((g) => g.name).join(", ")}
                </p>
                <p className="mt-3 line-clamp-3 max-w-2xl text-sm leading-relaxed text-[#94a3b8]">
                  {hero.synopsis ?? "No synopsis available."}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    href={`/watch/${hero.mal_id}`}
                    className="rounded-lg bg-[#8b5cf6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7c3aed]"
                  >
                    ▶ Watch Now
                  </Link>
                  <Link
                    href={`/anime/${hero.mal_id}`}
                    className="rounded-lg border border-[#25283a] bg-[#080910]/70 px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#191d30]"
                  >
                    Details
                  </Link>
                </div>
                {heroes.length > 1 && (
                  <div className="mt-6 flex items-center gap-2">
                    {heroes.map((h, i) => (
                      <button
                        key={h.mal_id}
                        onClick={() => setHeroIndex(i)}
                        aria-label={`Show ${h.title_english ?? h.title}`}
                        className={`h-1.5 rounded-full transition-all ${i === heroIndex % heroes.length ? "w-8 bg-[#8b5cf6]" : "w-3 bg-[#94a3b8]/50 hover:bg-[#94a3b8]"}`}
                      />
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </section>
      )}

      {fromMock && (
        <p className="mt-4 rounded-lg border border-amber-900 bg-amber-950 px-3 py-2 text-xs text-amber-200">
          Jikan API is unreachable from this browser right now (it rate-limits / blocks some
          networks) — showing built-in sample data. The page still works; retry later for live data.
        </p>
      )}

      {loading ? (
        <p className="mt-10 text-center text-[#94a3b8]">Loading anime from Jikan…</p>
      ) : (
        <>
          <Row id="trending" title="Trending" subtitle="Most popular anime right now" items={top.slice(0, 12)} href="/browse" />

          {/* Continue Watching — from the local watchlist / library */}
          <section className="mt-10">
            <div className="mb-4 flex items-end justify-between">
              <div>
                <h2 className="text-2xl font-bold text-white">Continue Watching</h2>
                <p className="mt-1 text-xs text-[#94a3b8]">From your library — saved in your browser for now</p>
              </div>
              <Link href="/watchlist" className="text-sm text-[#22d3ee] hover:text-white">My Library →</Link>
            </div>
            {watchlist.length === 0 ? (
              <div className="rounded-xl border border-[#25283a] bg-[#111321] p-6 text-center">
                <p className="text-sm text-[#94a3b8]">Nothing here yet — add anime to your watchlist and it will show up here.</p>
                <Link href="/browse" className="mt-3 inline-block rounded-lg bg-[#8b5cf6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7c3aed]">
                  Explore anime →
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {watchlist.slice(0, 6).map((item) => (
                  <Link key={item.mal_id} href={`/anime/${item.mal_id}`} className="group overflow-hidden rounded-xl border border-[#25283a] bg-[#111321] hover:border-[#8b5cf6]/60">
                    <div className="aspect-[3/4] overflow-hidden bg-[#191d30]">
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
          </section>

          <Row id="latest" title="Latest Episodes" subtitle="Currently airing — new episodes as they are listed on Jikan" items={airing} href="/schedule" />
          <Row id="season" title="Popular This Season" subtitle="What everyone is watching this season" items={season} href="/browse" />
          <Row id="top-rated" title="Top Rated" subtitle="Highest-scored anime of all time" items={[...top].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 12)} href="/browse" />
          <Row id="recommended" title="Recommended For You" subtitle={watchlist.length ? "Based on your library — genre similarity, AI stub" : "Based on top-rated anime — add to your library for personal picks"} items={recommended} href="/ai" />
          <Row id="movies" title="Movies / Specials" subtitle="Anime movies and specials" items={movies} href="/movies" />
          <Row id="upcoming" title="Upcoming" subtitle="Coming soon — next season and beyond" items={upcoming} href="/schedule" />
        </>
      )}
    </div>
  );
}
