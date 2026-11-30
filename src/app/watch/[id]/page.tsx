"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import HlsPlayer from "@/components/HlsPlayer";
import WatchlistButton from "@/components/WatchlistButton";
import { DEMO_STREAMS } from "@/lib/demo-streams";
import { officialWatchLinks } from "@/lib/video-sources";
import { getAnimeById, getAnimeEpisodes, type Anime, type AnimeEpisode } from "@/lib/api-client";
import { setLibraryProgress, useLibraryItem } from "@/lib/library";

// Watch page — Phase 5: episode list with autoplay-next, resume position
// (per anime + episode + stream, in localStorage), and progress saved to
// the library when an episode finishes. The video is still a legal demo
// stream only — every episode plays the same demo stream, labelled
// honestly as "Demo episode N", because ANIMYRA hosts no anime episodes.
export default function WatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [anime, setAnime] = useState<Anime | null>(null);
  const [streamId, setStreamId] = useState(DEMO_STREAMS[0].id);
  const stream = DEMO_STREAMS.find((s) => s.id === streamId) ?? DEMO_STREAMS[0];
  const [episodes, setEpisodes] = useState<AnimeEpisode[]>([]);
  const [episodesAvailable, setEpisodesAvailable] = useState(true);
  const [epPage, setEpPage] = useState(1);
  const [epHasNext, setEpHasNext] = useState(false);
  const [epLoadingMore, setEpLoadingMore] = useState(false);
  const [episode, setEpisode] = useState(1);
  const libraryItem = useLibraryItem(Number(id));

  useEffect(() => {
    let cancelled = false;
    getAnimeById(id).then((r) => {
      if (!cancelled) setAnime(r.data);
    });
    getAnimeEpisodes(id, 1).then((r) => {
      if (cancelled) return;
      setEpisodes(r.data);
      setEpisodesAvailable(r.available);
      setEpPage(1);
      setEpHasNext(r.hasNextPage);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Start on the episode after the saved progress, when there is any.
  useEffect(() => {
    if (libraryItem && libraryItem.progress > 0) {
      setEpisode(libraryItem.progress + 1);
    }
    // Only on first load of this anime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libraryItem?.mal_id]);

  const totalEpisodes = anime?.episodes ?? null;
  const hasNext =
    (totalEpisodes != null && episode < totalEpisodes) ||
    (episodes.length > 0 && episode < episodes[episodes.length - 1].episode);
  const nextLabel = hasNext ? `Demo episode ${episode + 1}` : null;

  const playNext = () => {
    const next = episode + 1;
    void setLibraryProgress(Number(id), episode);
    setEpisode(next);
  };

  const pickEpisode = (n: number) => {
    void setLibraryProgress(Number(id), Math.max(0, n - 1));
    setEpisode(n);
  };

  // Long series (e.g. One Piece, 1000+ episodes) load 100 at a time —
  // the button below appends the next page so every episode stays
  // tappable instead of stopping at episode 100.
  const loadMoreEpisodes = async () => {
    if (epLoadingMore || !epHasNext) return;
    setEpLoadingMore(true);
    try {
      const r = await getAnimeEpisodes(id, epPage + 1);
      if (r.data.length) {
        setEpisodes((prev) => [...prev, ...r.data.filter((e) => !prev.some((p) => p.episode === e.episode))]);
        setEpPage(epPage + 1);
        setEpHasNext(r.hasNextPage);
      } else {
        setEpHasNext(false);
      }
    } finally {
      setEpLoadingMore(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      {/* Unmistakable demo notice, first thing on the page: the player
          below is a public test stream, never the real episode. */}
      <div className="mt-4 rounded-lg border border-amber-900 bg-amber-950 px-3 py-2 text-xs font-medium text-amber-200">
        Demo player only — this is <strong>not</strong> the real episode. The video below is a
        public test stream. To watch the real episodes, use the licensed services linked
        under the player.
      </div>
      <p className="mt-6 text-sm">
        <Link href={`/anime/${id}`} className="text-violet-300 hover:text-violet-200">← Back to details</Link>
      </p>
      <h1 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
        {anime ? (anime.title_english ?? anime.title) : "Loading…"}
      </h1>
      <p className="mt-1 text-sm text-[#94a3b8]">
        Demo player — legal public test streams only. This is <strong className="text-zinc-200">not</strong> the
        actual anime episode: every episode below plays the same demo stream, labelled as a demo.
        See README.md for how to convert your own legal video to HLS.
      </p>

      {/* Edge-to-edge on phones, like a mobile video app — the boxed
          desktop-style frame is only kept on wider screens. */}
      <div className="mt-6 -mx-4 sm:mx-0">
        <HlsPlayer
          key={`${stream.url}-ep${episode}`}
          src={stream.url}
          title={`${stream.label} — demo episode ${episode}`}
          resumeKey={`${id}-ep${episode}-${streamId}`}
          nextEpisodeLabel={nextLabel}
          onPlayNext={hasNext ? playNext : undefined}
          containerClassName="relative overflow-hidden bg-black sm:rounded-xl sm:border sm:border-[#25283a]"
        />
      </div>

      {/* Real episodes live on licensed services — the demo player can
          never play them, so tapping an episode must offer a real path. */}
      {anime && (
        <div className="mt-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#94a3b8]">
            Watch the real episodes on
          </h2>
          <p className="mt-1 text-xs text-[#94a3b8]">
            ANIMYRA hosts no episodes. Watch the real episode on the service that licensed it:
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {officialWatchLinks(anime).map((s) => (
              <a
                key={s.id}
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#25283a] bg-[#111321] px-3 py-2.5 text-sm font-semibold text-white hover:border-[#8b5cf6]/60"
              >
                <span>{s.name}</span>
                <span className="shrink-0 text-xs font-normal text-[#94a3b8]">Search there ↗</span>
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#94a3b8]">
          Episodes {totalEpisodes ? `(${totalEpisodes})` : ""}
        </h2>
        {!episodesAvailable ? (
          <p className="mt-2 text-sm text-[#94a3b8]">
            The episode list is unavailable right now — no episode data could be loaded for this title.
            You can still play the demo stream above.
          </p>
        ) : episodes.length === 0 ? (
          <p className="mt-2 text-sm text-[#94a3b8]">No episode list for this title yet.</p>
        ) : (
          <>
            <div className="mt-2 flex max-h-48 flex-wrap gap-2 overflow-y-auto rounded-xl border border-[#25283a] bg-[#111321] p-3">
              {episodes.map((e) => (
                <button
                  key={e.episode}
                  onClick={() => pickEpisode(e.episode)}
                  title={e.title ?? `Episode ${e.episode}`}
                  className={`min-h-11 min-w-11 rounded-lg px-3 py-2 text-sm font-semibold ${
                    e.episode === episode
                      ? "bg-[#8b5cf6] text-white"
                      : "bg-[#191d30] text-zinc-300 hover:bg-zinc-700"
                  }`}
                >
                  {e.episode}
                </button>
              ))}
            </div>
            {epHasNext && (
              <button
                type="button"
                onClick={() => void loadMoreEpisodes()}
                disabled={epLoadingMore}
                className="mt-3 w-full rounded-lg border border-[#25283a] bg-[#111321] px-4 py-2.5 text-sm font-semibold text-white hover:border-[#8b5cf6]/60 disabled:opacity-50"
              >
                {epLoadingMore ? "Loading…" : "Load more episodes →"}
              </button>
            )}
          </>
        )}
        {libraryItem && (
          <p className="mt-2 text-xs text-[#94a3b8]">
            Your progress: episode {libraryItem.progress}
            {totalEpisodes ? ` of ${totalEpisodes}` : ""} · {libraryItem.status}
          </p>
        )}
      </div>

      <div className="mt-6">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#94a3b8]">Demo source</h2>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {DEMO_STREAMS.map((s) => (
            <button
              key={s.id}
              onClick={() => setStreamId(s.id)}
              className={`rounded-xl border p-3 text-left transition ${
                s.id === streamId ? "border-violet-500 bg-[#8b5cf6]/20" : "border-[#25283a] bg-[#111321] hover:border-zinc-600"
              }`}
            >
              <span className="block text-sm font-semibold text-white">{s.label}</span>
              <span className="mt-1 block text-xs text-[#94a3b8]">{s.description}</span>
              <span className="mt-1 block truncate text-[11px] text-[#94a3b8]">{s.url}</span>
            </button>
          ))}
        </div>
      </div>

      {anime && (
        <div className="mt-6 max-w-sm">
          <WatchlistButton anime={anime} />
        </div>
      )}
    </div>
  );
}
