"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import AnimeCard from "@/components/AnimeCard";
import WatchlistButton from "@/components/WatchlistButton";
import { getAnimeById, getTopAnime, type Anime } from "@/lib/api-client";
import { recommendSimilar } from "@/lib/recommendations";

export default function AnimeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [anime, setAnime] = useState<Anime | null>(null);
  const [similar, setSimilar] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromMock, setFromMock] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    (async () => {
      const [detail, top] = await Promise.all([getAnimeById(id), getTopAnime(24)]);
      if (cancelled) return;
      if (!detail.data) {
        setNotFound(true);
      } else {
        setAnime(detail.data);
        setSimilar(recommendSimilar(detail.data, top.data, 6));
      }
      setFromMock(detail.fromMock || top.fromMock);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [id, retry]);

  if (loading) return <p className="mt-16 text-center text-[#94a3b8]">Loading…</p>;
  if (notFound || !anime) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-white">Anime not found</h1>
        <p className="mt-2 text-[#94a3b8]">Jikan and AniList may both be down, or this ID does not exist.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            onClick={() => setRetry((r) => r + 1)}
            className="rounded-lg bg-[#8b5cf6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7c3aed]"
          >
            ↻ Try again
          </button>
          <Link href="/browse" className="rounded-lg border border-[#25283a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#191d30]">← Back to Explore</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <div className="mt-8 flex flex-col gap-6 sm:flex-row">
        <img src={anime.images.jpg.image_url} alt={anime.title} className="h-80 w-56 shrink-0 rounded-xl object-cover" />
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold text-white sm:text-4xl">{anime.title_english ?? anime.title}</h1>
          {anime.title_japanese && <p className="mt-1 text-sm text-[#94a3b8]">{anime.title_japanese}</p>}
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {anime.score != null && <span className="rounded bg-amber-900/60 px-2 py-1 font-bold text-amber-300">★ {anime.score.toFixed(2)} ({anime.scored_by?.toLocaleString() ?? "—"} votes)</span>}
            {anime.rank && <span className="rounded bg-[#191d30] px-2 py-1 text-zinc-300">Rank #{anime.rank}</span>}
            {anime.status && <span className="rounded bg-[#191d30] px-2 py-1 text-zinc-300">{anime.status}</span>}
            {anime.year && <span className="rounded bg-[#191d30] px-2 py-1 text-zinc-300">{anime.year}</span>}
            {anime.episodes && <span className="rounded bg-[#191d30] px-2 py-1 text-zinc-300">{anime.episodes} episodes</span>}
            {anime.type && <span className="rounded bg-[#191d30] px-2 py-1 text-zinc-300">{anime.type}</span>}
            {anime.rating && <span className="rounded bg-[#191d30] px-2 py-1 text-zinc-300">{anime.rating}</span>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {(anime.genres ?? []).map((g) => (
              <Link key={g.mal_id} href={`/browse?q=&genre=${g.mal_id}`} className="rounded-full border border-violet-500/50 px-3 py-1 text-xs text-violet-300 hover:bg-[#8b5cf6]/20">
                {g.name}
              </Link>
            ))}
          </div>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-zinc-300">{anime.synopsis ?? "No synopsis available."}</p>
          <div className="mt-6 flex max-w-md flex-col gap-3 sm:flex-row">
            <Link href={`/watch/${anime.mal_id}`} className="rounded-lg bg-[#8b5cf6] px-5 py-2.5 text-center text-sm font-semibold text-white hover:bg-[#7c3aed]">
              ▶ Watch demo
            </Link>
            <div className="flex-1"><WatchlistButton anime={anime} /></div>
          </div>
          {fromMock && (
            <p className="mt-4 max-w-xl rounded-lg border border-amber-900 bg-amber-950 px-3 py-2 text-xs text-amber-200">
              Showing sample data — Jikan and AniList were both unreachable from our server.
            </p>
          )}
        </div>
      </div>

      {similar.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-1 text-2xl font-bold text-white">More like this</h2>
          <p className="mb-4 text-xs text-[#94a3b8]">AI stub: ranked by shared genres, then score. No API key needed.</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {similar.map((a, i) => (
              <AnimeCard key={a.mal_id} anime={a} index={i} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
