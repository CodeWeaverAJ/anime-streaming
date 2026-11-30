"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import AnimeCard from "@/components/AnimeCard";
import LibraryControls from "@/components/LibraryControls";
import WatchlistButton from "@/components/WatchlistButton";
import WhereToWatch from "@/components/WhereToWatch";
import { getAnimeById, getTopAnime, getAnimeCharacters, getAnimeEpisodes, type Anime, type AnimeCharacter, type AnimeEpisode } from "@/lib/api-client";
import { recommendSimilar } from "@/lib/recommendations";

export default function AnimeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [anime, setAnime] = useState<Anime | null>(null);
  const [similar, setSimilar] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromMock, setFromMock] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [retry, setRetry] = useState(0);
  const [characters, setCharacters] = useState<AnimeCharacter[]>([]);
  const [charsAvailable, setCharsAvailable] = useState(true);
  const [showAllChars, setShowAllChars] = useState(false);
  const [episodes, setEpisodes] = useState<AnimeEpisode[]>([]);
  const [epAvailable, setEpAvailable] = useState(true);
  const [epPage, setEpPage] = useState(1);
  const [epHasNext, setEpHasNext] = useState(false);
  const [epLoadingMore, setEpLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    (async () => {
      const [detail, top, chars, eps] = await Promise.all([
        getAnimeById(id),
        getTopAnime(24),
        getAnimeCharacters(id),
        getAnimeEpisodes(id, 1),
      ]);
      if (cancelled) return;
      if (!detail.data) {
        setNotFound(true);
      } else {
        setAnime(detail.data);
        setSimilar(recommendSimilar(detail.data, top.data, 6));
      }
      setCharacters(chars.data);
      setCharsAvailable(chars.available);
      setEpisodes(eps.data);
      setEpAvailable(eps.available);
      setEpPage(1);
      setEpHasNext(eps.hasNextPage);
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
          <LibraryControls malId={anime.mal_id} />
          {fromMock && (
            <p className="mt-4 max-w-xl rounded-lg border border-amber-900 bg-amber-950 px-3 py-2 text-xs text-amber-200">
              Showing sample data — Jikan and AniList were both unreachable from our server.
            </p>
          )}
        </div>
      </div>

      {/* Trailer — official YouTube trailer only, where the source provides one */}
      <section className="mt-12">
        <h2 className="mb-4 text-2xl font-bold text-white">Trailer</h2>
        {anime.trailer?.youtube_id ? (
          <div className="aspect-video w-full max-w-3xl overflow-hidden rounded-xl border border-[#25283a] bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${anime.trailer.youtube_id}`}
              title={`${anime.title_english ?? anime.title} trailer`}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <p className="text-sm text-[#94a3b8]">No official trailer available for this anime.</p>
        )}
      </section>

      {/* Characters + voice actors */}
      <section className="mt-12">
        <h2 className="mb-1 text-2xl font-bold text-white">Characters</h2>
        <p className="mb-4 text-xs text-[#94a3b8]">Main and supporting characters, with their voice actors where available.</p>
        {!charsAvailable && characters.length === 0 ? (
          <p className="text-sm text-[#94a3b8]">Character data is not available for this anime right now.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {(showAllChars ? characters : characters.slice(0, 12)).map((c) => (
                <div key={c.name} className="overflow-hidden rounded-xl border border-[#25283a] bg-[#111321]">
                  {c.image_url ? (
                    <img src={c.image_url} alt={c.name} loading="lazy" className="aspect-[3/4] w-full object-cover object-top" />
                  ) : (
                    <div className="flex aspect-[3/4] w-full items-center justify-center bg-[#191d30] text-4xl text-[#94a3b8]">{c.name.charAt(0)}</div>
                  )}
                  <div className="p-3">
                    <p className="text-sm font-semibold text-white">{c.name}</p>
                    <p className="mt-1 text-xs text-[#22d3ee]">{c.role}</p>
                    {c.voice_actors.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {c.voice_actors.map((va) => (
                          <p key={`${va.name}-${va.language ?? ""}`} className="text-xs text-[#94a3b8]">
                            {va.name}{va.language ? ` · ${va.language}` : ""}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {characters.length > 12 && (
              <button
                onClick={() => setShowAllChars((v) => !v)}
                className="mt-4 rounded-lg border border-[#25283a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#191d30]"
              >
                {showAllChars ? "Show fewer" : `Show all ${characters.length} characters`}
              </button>
            )}
          </>
        )}
      </section>

      {/* Episode list */}
      <section className="mt-12">
        <h2 className="mb-1 text-2xl font-bold text-white">Episodes</h2>
        <p className="mb-4 text-xs text-[#94a3b8]">
          {anime.episodes ? `${anime.episodes} episodes in total` : "Episode list"}
        </p>
        {!epAvailable ? (
          <p className="text-sm text-[#94a3b8]">
            Episode titles are not available for this anime right now — Jikan is the only source
            for episode titles, and it did not answer. The episode count above is from the detail data.
          </p>
        ) : episodes.length === 0 ? (
          <p className="text-sm text-[#94a3b8]">No episodes listed yet for this anime.</p>
        ) : (
          <>
            <ol className="divide-y divide-[#25283a] overflow-hidden rounded-xl border border-[#25283a] bg-[#111321]">
              {episodes.map((ep) => (
                <li key={ep.episode} className="flex items-center gap-4 px-4 py-3">
                  <span className="w-10 shrink-0 rounded bg-[#191d30] px-2 py-1 text-center text-xs font-bold text-[#22d3ee]">
                    {ep.episode}
                  </span>
                  <span className="min-w-0 flex-1 text-sm text-white">{ep.title ?? `Episode ${ep.episode}`}</span>
                  {ep.filler && <span className="shrink-0 rounded bg-[#191d30] px-2 py-1 text-[11px] text-[#94a3b8]">Filler</span>}
                  {ep.recap && <span className="shrink-0 rounded bg-[#191d30] px-2 py-1 text-[11px] text-[#94a3b8]">Recap</span>}
                  {ep.aired && (
                    <span className="hidden shrink-0 text-xs text-[#94a3b8] sm:block">
                      {new Date(ep.aired).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                  )}
                </li>
              ))}
            </ol>
            {epHasNext && (
              <button
                disabled={epLoadingMore}
                onClick={async () => {
                  setEpLoadingMore(true);
                  const next = await getAnimeEpisodes(id, epPage + 1);
                  setEpisodes((prev) => [...prev, ...next.data]);
                  setEpPage(epPage + 1);
                  setEpHasNext(next.hasNextPage);
                  setEpLoadingMore(false);
                }}
                className="mt-4 rounded-lg border border-[#25283a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#191d30] disabled:opacity-50"
              >
                {epLoadingMore ? "Loading…" : "Load more episodes"}
              </button>
            )}
          </>
        )}
      </section>

      {similar.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-1 text-2xl font-bold text-white">More like this</h2>
          <p className="mb-4 text-xs text-[#94a3b8]">Ranked by shared genres, themes, studio, score and era. No API key needed.</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {similar.map((a, i) => (
              <AnimeCard key={a.mal_id} anime={a} index={i} />
            ))}
          </div>
        </section>
      )}

      <WhereToWatch anime={anime} />
    </div>
  );
}
