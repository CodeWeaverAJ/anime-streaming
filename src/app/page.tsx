"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import AnimeCard from "@/components/AnimeCard";
import { BackgroundBeams } from "@/components/ui/background-beams";
import { InfiniteMovingCards } from "@/components/ui/infinite-moving-cards";
import { TextGenerateEffect } from "@/components/ui/text-generate-effect";
import { getAnimeById, getSeasonNow, getTopAnime, getTopFiltered, getUpcoming, type Anime } from "@/lib/api-client";
import { useLibrary } from "@/lib/library";
import { recommendSimilar } from "@/lib/recommendations";

function Row({ id, title, subtitle, items, href, isSample }: { id?: string; title: string; subtitle?: string; items: Anime[]; href?: string; isSample?: boolean }) {
  if (!items.length) return null;
  return (
    <section id={id} className="mt-10">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-white">{title}</h2>
            {isSample && (
              <span className="rounded-full border border-amber-900 bg-amber-950 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                Sample data
              </span>
            )}
          </div>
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

// Trending uses the Aceternity InfiniteMovingCards marquee instead of the
// grid Row: same heading / subtitle / Browse all link / Sample badge,
// but the posters auto-scroll in a loop (pause on hover).
function TrendingRow({ items, href, isSample }: { items: Anime[]; href?: string; isSample?: boolean }) {
  if (!items.length) return null;
  return (
    <section id="trending" className="mt-10">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-white">Trending</h2>
            {isSample && (
              <span className="rounded-full border border-amber-900 bg-amber-950 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                Sample data
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#94a3b8]">Most popular anime right now</p>
        </div>
        {href && <Link href={href} className="text-sm text-[#22d3ee] hover:text-white">Browse all →</Link>}
      </div>
      <InfiniteMovingCards
        speed="slow"
        items={items.map((a) => ({
          quote: a.title_english ?? a.title,
          name: a.title_english ?? a.title,
          title: (a.genres ?? []).map((g) => g.name).join(" · ") || a.type || "Anime",
          image: a.images.jpg.image_url,
          score: a.score,
          href: `/anime/${a.mal_id}`,
        }))}
      />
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
  const { items: watchlist } = useLibrary();
  const [loading, setLoading] = useState(true);
  // Per-list sample flags: a list is "sample" when neither the server
  // nor the browser fallback could load real anime for it. The big
  // amber warning shows ONLY when every list is sample — one mock row
  // must not brand the whole page as sample data.
  const [mockFlags, setMockFlags] = useState({ top: false, season: false, airing: false, movies: false, upcoming: false });
  const allMock = mockFlags.top && mockFlags.season && mockFlags.airing && mockFlags.movies && mockFlags.upcoming;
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
      setMockFlags({ top: t.fromMock, season: s.fromMock, airing: a.fromMock, movies: m.fromMock, upcoming: u.fromMock });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Recommended For You: seed from the first library item if there is one,
  // otherwise from the top-rated anime. Re-runs when the library loads
  // (it loads async, and from Supabase when signed in).
  useEffect(() => {
    if (!top.length) return;
    let cancelled = false;
    (async () => {
      const seed = watchlist.length
        ? (await getAnimeById(String(watchlist[0].mal_id))).data ?? top[0]
        : top[0];
      if (!cancelled && seed) setRecommended(recommendSimilar(seed, top, 6));
    })();
    return () => {
      cancelled = true;
    };
  }, [watchlist, top]);

  const heroes = (season.length ? season : top).slice(0, 5);
  const hero = heroes[heroIndex % Math.max(heroes.length, 1)];
  // Manual hero control (swipe / drag / dots) only records the time of
  // the last move — the auto-advance timer itself is one stable
  // interval that never gets torn down by a manual swipe, so it can
  // never get stuck stopped after the viewer slides it by hand.
  const lastHeroMove = useRef(Date.now());
  const dragStartX = useRef<number | null>(null);
  const heroDragged = useRef(false);
  const goHero = (next: number) => {
    if (heroes.length < 1) return;
    setHeroIndex(((next % heroes.length) + heroes.length) % heroes.length);
    lastHeroMove.current = Date.now();
  };

  useEffect(() => {
    if (heroes.length < 2) return;
    // Slow auto-advance, always running — no arrows on screen.
    // Checks once a second and advances only when 8s have passed
    // since the last manual or automatic move.
    lastHeroMove.current = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - lastHeroMove.current < 8000) return;
      lastHeroMove.current = Date.now();
      setHeroIndex((i) => (i + 1) % heroes.length);
    }, 1000);
    return () => clearInterval(timer);
  }, [heroes.length]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      {/* Cinematic hero carousel */}
      {hero && (
        <section
          className="relative mt-6 touch-pan-y overflow-hidden rounded-2xl border border-[#25283a] bg-[#111321]"
          onPointerDown={(e) => {
            dragStartX.current = e.clientX;
            heroDragged.current = false;
            // Capture the pointer so the matching pointerup is delivered
            // to this section even if the finger drifts off it mid-swipe.
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragStartX.current != null && Math.abs(e.clientX - dragStartX.current) > 10) {
              heroDragged.current = true;
            }
          }}
          onPointerUp={(e) => {
            if (dragStartX.current == null) return;
            const dx = e.clientX - dragStartX.current;
            dragStartX.current = null;
            if (Math.abs(dx) < 50) return; // short tap / wobble, not a swipe
            goHero(heroIndex + (dx < 0 ? 1 : -1));
          }}
          onPointerCancel={() => {
            dragStartX.current = null;
          }}
          onClickCapture={(e) => {
            // A drag that ends on Watch Now / Details / a dot must not
            // also fire that link — only a real tap may.
            if (heroDragged.current) {
              e.preventDefault();
              e.stopPropagation();
              heroDragged.current = false;
            }
          }}
        >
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
              <div className="relative z-10 flex min-h-[420px] flex-col justify-end p-6 sm:min-h-[480px] sm:p-10">
                <p className="text-xs font-bold uppercase tracking-widest text-[#22d3ee]">
                  ANIMYRA Originals · Trending this season
                </p>
                <TextGenerateEffect
                  words={hero.title_english ?? hero.title}
                  className="mt-2 max-w-2xl text-3xl font-extrabold text-white sm:text-5xl"
                />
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
                        onClick={() => goHero(i)}
                        aria-label={`Show ${h.title_english ?? h.title}`}
                        className={`h-1.5 rounded-full transition-all ${i === heroIndex % heroes.length ? "w-8 bg-[#8b5cf6]" : "w-3 bg-[#94a3b8]/50 hover:bg-[#94a3b8]"}`}
                      />
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
          {/* Aceternity beams: the hero poster is full-bleed and opaque, so
              beams placed strictly behind it would be invisible. They sit
              above the poster but below the text/buttons (content div is
              z-10, beams are pointer-events-none), so every control stays
              clickable. */}
          <BackgroundBeams className="pointer-events-none" />
          {/* No arrows on the hero: it auto-advances slowly on its own,
              and the viewer slides it by swiping (touch) or dragging
              (mouse) either side, or tapping the dots below. */}
        </section>
      )}

      {allMock && (
        <p className="mt-4 rounded-lg border border-amber-900 bg-amber-950 px-3 py-2 text-xs text-amber-200">
          Live anime data could not be loaded from Jikan or AniList — neither
          from our server nor from your browser — so this page is showing
          built-in sample data. Everything still works; retry later for live data.
        </p>
      )}

      {loading ? (
        <p className="mt-10 text-center text-[#94a3b8]">Loading anime…</p>
      ) : (
        <>
          <TrendingRow items={top.slice(0, 12)} href="/browse" isSample={mockFlags.top} />

          {/* Continue Watching — from your library (Supabase when signed in, browser when signed out) */}
          <section className="mt-10">
            <div className="mb-4 flex items-end justify-between">
              <div>
                <h2 className="text-2xl font-bold text-white">Continue Watching</h2>
                <p className="mt-1 text-xs text-[#94a3b8]">From your library</p>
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

          <Row id="latest" title="Latest Episodes" subtitle="Currently airing — new episodes as they are listed" items={airing} href="/schedule" isSample={mockFlags.airing} />          <Row id="season" title="Popular This Season" subtitle="What everyone is watching this season" items={season} href="/browse" isSample={mockFlags.season} />
          <Row id="top-rated" title="Top Rated" subtitle="Highest-scored anime of all time" items={[...top].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 12)} href="/browse" isSample={mockFlags.top} />
          <Row id="recommended" title="Recommended For You" subtitle={watchlist.length ? "Based on your library — weighted similarity" : "Based on top-rated anime — add to your library for personal picks"} items={recommended} href="/ai" isSample={mockFlags.top} />
          <Row id="movies" title="Movies / Specials" subtitle="Anime movies and specials" items={movies} href="/movies" isSample={mockFlags.movies} />
          <Row id="upcoming" title="Upcoming" subtitle="Coming soon — next season and beyond" items={upcoming} href="/schedule" isSample={mockFlags.upcoming} />
        </>
      )}
    </div>
  );
}
