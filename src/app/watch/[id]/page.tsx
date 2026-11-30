"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import HlsPlayer from "@/components/HlsPlayer";
import WatchlistButton from "@/components/WatchlistButton";
import { DEMO_STREAMS } from "@/lib/demo-streams";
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

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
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

      <div className="mt-6">
        <HlsPlayer
          key={`${stream.url}-ep${episode}`}
          src={stream.url}
          title={`${stream.label} — demo episode ${episode}`}
          resumeKey={`${id}-ep${episode}-${streamId}`}
          nextEpisodeLabel={nextLabel}
          onPlayNext={hasNext ? playNext : undefined}
        />
      </div>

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
          <div className="mt-2 flex max-h-48 flex-wrap gap-2 overflow-y-auto rounded-xl border border-[#25283a] bg-[#111321] p-3">
            {episodes.map((e) => (
              <button
                key={e.episode}
                onClick={() => pickEpisode(e.episode)}
                title={e.title ?? `Episode ${e.episode}`}
                className={`min-w-11 rounded-lg px-3 py-2 text-sm font-semibold ${
                  e.episode === episode
                    ? "bg-[#8b5cf6] text-white"
                    : "bg-[#191d30] text-zinc-300 hover:bg-zinc-700"
                }`}
              >
                {e.episode}
              </button>
            ))}
          </div>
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
