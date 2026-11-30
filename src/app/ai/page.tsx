"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AnimeCard from "@/components/AnimeCard";
import { getAnimeById, getTopAnime, type Anime } from "@/lib/api-client";
import { useLibrary } from "@/lib/library";
import {
  librarySeedWeight,
  recommendFromLibrary,
  recommendSimilar,
  type ScoredRecommendation,
} from "@/lib/recommendations";

// Phase 7 AI Discovery: personal recommendations from the whole library
// (Watching / Completed weigh double), with a short reason per pick.
// Scoring is weighted genre/theme/studio/score/era similarity — no API
// key, no model. Natural-language search lives on Explore, and the
// rule-based assistant lives at /ai/assistant.
export default function AiPage() {
  const [recommended, setRecommended] = useState<Anime[]>([]);
  const [reasons, setReasons] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [personal, setPersonal] = useState(false);
  const { items: library } = useLibrary();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const t = await getTopAnime(24);
      if (cancelled) return;
      if (!library.length) {
        const seed = t.data[0];
        if (seed) setRecommended(recommendSimilar(seed, t.data, 12));
        setReasons({});
        setPersonal(false);
        setLoading(false);
        return;
      }
      const seeds: { anime: Anime; weight: number; libraryStatus?: string }[] = [];
      for (const item of library.slice(0, 5)) {
        const found = (await getAnimeById(String(item.mal_id))).data;
        if (found) seeds.push({ anime: found, weight: librarySeedWeight(item), libraryStatus: item.status });
      }
      if (cancelled) return;
      if (!seeds.length) {
        const seed = t.data[0];
        if (seed) setRecommended(recommendSimilar(seed, t.data, 12));
        setPersonal(false);
      } else {
        const recs: ScoredRecommendation[] = recommendFromLibrary(seeds, t.data, 12);
        setRecommended(recs.map((r) => r.anime));
        setReasons(Object.fromEntries(recs.map((r) => [r.anime.mal_id, r.reasons[0]])));
        setPersonal(true);
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [library]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">AI Discovery</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">
        {personal
          ? "Recommended from your whole library — what you're watching and finished counts double."
          : "Recommended from top-rated anime — add anime to your library for personal picks."}{" "}
        Picks are ranked by shared genres, themes, studio, score and era. No API key, no model.
      </p>
      <p className="mt-3 text-sm">
        <Link href="/ai/assistant" className="text-[#22d3ee] hover:text-white">
          Ask the AI Assistant →
        </Link>
        <span className="mx-2 text-[#94a3b8]">·</span>
        <Link href="/browse" className="text-[#22d3ee] hover:text-white">
          Describe what you want on Explore →
        </Link>
      </p>
      {loading ? (
        <p className="mt-10 text-center text-[#94a3b8]">Finding recommendations…</p>
      ) : (
        <>
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {recommended.map((a, i) => <AnimeCard key={a.mal_id} anime={a} index={i} />)}
          </div>
          {personal && (
            <ul className="mt-8 space-y-1 text-sm text-[#94a3b8]">
              {recommended.map((a) => (
                <li key={a.mal_id}>
                  <span className="font-semibold text-zinc-200">{a.title_english ?? a.title}</span>
                  {reasons[a.mal_id] ? ` — ${reasons[a.mal_id]}` : ""}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
