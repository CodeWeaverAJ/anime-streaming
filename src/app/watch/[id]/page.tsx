"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import HlsPlayer from "@/components/HlsPlayer";
import WatchlistButton from "@/components/WatchlistButton";
import { DEMO_STREAMS } from "@/lib/demo-streams";
import { getAnimeById, type Anime } from "@/lib/jikan";

export default function WatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [anime, setAnime] = useState<Anime | null>(null);
  const [streamId, setStreamId] = useState(DEMO_STREAMS[0].id);
  const stream = DEMO_STREAMS.find((s) => s.id === streamId) ?? DEMO_STREAMS[0];

  useEffect(() => {
    let cancelled = false;
    getAnimeById(id).then((r) => {
      if (!cancelled) setAnime(r.data);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <p className="mt-6 text-sm">
        <Link href={`/anime/${id}`} className="text-violet-300 hover:text-violet-200">← Back to details</Link>
      </p>
      <h1 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
        {anime ? (anime.title_english ?? anime.title) : "Loading…"}
      </h1>
      <p className="mt-1 text-sm text-zinc-400">
        Demo player — legal public test streams only. This is <strong className="text-zinc-200">not</strong> the
        actual anime episode. See README.md for how to convert your own legal video to HLS.
      </p>

      <div className="mt-6">
        <HlsPlayer key={stream.url} src={stream.url} title={stream.label} />
      </div>

      <div className="mt-6">
        <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">Demo source</h2>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {DEMO_STREAMS.map((s) => (
            <button
              key={s.id}
              onClick={() => setStreamId(s.id)}
              className={`rounded-xl border p-3 text-left transition ${
                s.id === streamId ? "border-violet-500 bg-violet-950/50" : "border-zinc-800 bg-zinc-900 hover:border-zinc-600"
              }`}
            >
              <span className="block text-sm font-semibold text-white">{s.label}</span>
              <span className="mt-1 block text-xs text-zinc-400">{s.description}</span>
              <span className="mt-1 block truncate text-[11px] text-zinc-500">{s.url}</span>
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
