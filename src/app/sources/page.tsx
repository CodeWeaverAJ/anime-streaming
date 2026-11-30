import { allSourceKinds, demoSources } from "@/lib/video-sources";

// Sources — Phase 6: the complete, honest list of where ANIMYRA's video
// comes from. Three kinds only: official trailers, demo test streams,
// and outbound links to licensed services. No episodes are hosted,
// scraped, embedded or mirrored anywhere on the site.
export default function SourcesPage() {
  const kinds = allSourceKinds();
  const demos = demoSources();

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">Video Sources</h1>
      <p className="mt-2 text-sm leading-relaxed text-[#94a3b8]">
        ANIMYRA is a discovery platform, not a video host. It lists anime metadata from Jikan
        and AniList, and video comes only from the authorised sources below. If a source is
        not on this page, it is not a source on ANIMYRA.
      </p>

      {kinds.map((k) => (
        <section key={k.kind} className="mt-8 rounded-xl border border-[#25283a] bg-[#111321] p-6">
          <h2 className="text-lg font-bold text-white">{k.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">{k.body}</p>
          {k.kind === "demo-stream" && (
            <ul className="mt-4 space-y-2">
              {demos.map((d) => (
                <li key={d.id} className="text-sm">
                  <span className="font-semibold text-white">{d.name}</span>
                  <span className="text-[#94a3b8]"> — {d.description}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}

      <p className="mt-8 text-xs leading-relaxed text-[#94a3b8]">
        Metadata: Jikan (MyAnimeList data) and AniList. Posters and synopses come from those
        services. The demo player on each Watch page uses the test streams listed above.
      </p>
    </div>
  );
}
