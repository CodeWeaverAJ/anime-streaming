// Where to watch — Phase 6: outbound links to licensed services for
// one anime, plus its official trailer link when one exists. These are
// plain links: the episode plays on the licensed service, never here.
"use client";

import { officialWatchLinks, trailerSource } from "@/lib/video-sources";
import type { Anime } from "@/lib/jikan";

export default function WhereToWatch({ anime }: { anime: Anime }) {
  const links = officialWatchLinks(anime);
  const trailer = trailerSource(anime);

  return (
    <section className="mt-12">
      <h2 className="mb-2 text-2xl font-bold text-white">Where to watch</h2>
      <p className="text-sm text-[#94a3b8]">
        ANIMYRA hosts no episodes. Watch the real thing on a licensed service — availability
        varies by country, so check the title on each service.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {links.map((l) => (
          <a
            key={l.id}
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-[#25283a] bg-[#111321] px-4 py-2 text-sm font-semibold text-white hover:border-[#8b5cf6]"
          >
            {l.name} ↗
          </a>
        ))}
        {trailer?.url && (
          <a
            href={trailer.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-red-900 bg-red-950/40 px-4 py-2 text-sm font-semibold text-red-200 hover:border-red-500"
          >
            Official trailer on YouTube ↗
          </a>
        )}
      </div>
    </section>
  );
}
