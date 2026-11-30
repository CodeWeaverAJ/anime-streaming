// Video Source Manager — Phase 6.
// ANIMYRA hosts no video and copies no episodes. Every playable or
// watchable thing on the site comes from exactly one of these authorised
// kinds, and this module is the single place that lists them:
//   1. Official trailers — the anime's own YouTube trailer, as provided
//      by Jikan / AniList metadata (youtube-nocookie embed).
//   2. Demo streams — public legal HLS test streams (see demo-streams.ts)
//      used only to test the player; they are NOT anime episodes.
//   3. Official watch links — plain links out to licensed streaming
//      services, so the viewer watches the real episode on the service
//      that licensed it. ANIMYRA never embeds, mirrors or re-hosts them.
// Anything not in this list is not a video source on ANIMYRA.

import { DEMO_STREAMS, type DemoStream } from "./demo-streams";
import type { Anime } from "./jikan";

export type VideoSourceKind = "trailer" | "demo-stream" | "official-link";

export interface VideoSource {
  id: string;
  kind: VideoSourceKind;
  name: string;
  description: string;
  /** Outbound URL, when the source is a link (never an embed of episodes). */
  url?: string;
  /** Embed URL, only for the official YouTube trailer. */
  embedUrl?: string;
}

/** The anime's official trailer, when Jikan / AniList provided one. */
export function trailerSource(anime: Anime): VideoSource | null {
  const yt = anime.trailer?.youtube_id;
  if (!yt) return null;
  return {
    id: `trailer-${anime.mal_id}`,
    kind: "trailer",
    name: "Official trailer",
    description: "The anime's own trailer on YouTube, as listed by Jikan / AniList.",
    url: anime.trailer?.url ?? `https://www.youtube.com/watch?v=${yt}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${yt}`,
  };
}

/** The legal demo streams the player is tested with. */
export function demoSources(): VideoSource[] {
  return DEMO_STREAMS.map((s: DemoStream) => ({
    id: `demo-${s.id}`,
    kind: "demo-stream" as const,
    name: s.label,
    description: `${s.description} — demo stream only, not an anime episode.`,
    url: s.url,
  }));
}

// Licensed services, as search links for a title. These are outbound
// links only: the episode plays on the service itself.
const OFFICIAL_SERVICES: { name: string; description: string; searchUrl: (q: string) => string }[] = [
  {
    name: "Crunchyroll",
    description: "Licensed anime streaming — search for the title there.",
    searchUrl: (q) => `https://www.crunchyroll.com/search?q=${q}`,
  },
  {
    name: "Netflix",
    description: "Licensed anime catalogue — search for the title there.",
    searchUrl: (q) => `https://www.netflix.com/search?q=${q}`,
  },
  {
    name: "Hulu",
    description: "Licensed anime catalogue — search for the title there.",
    searchUrl: (q) => `https://www.hulu.com/search?q=${q}`,
  },
  {
    name: "HIDIVE",
    description: "Licensed anime streaming — search for the title there.",
    searchUrl: (q) => `https://www.hidive.com/search?q=${q}`,
  },
  {
    name: "Prime Video",
    description: "Licensed anime catalogue — search for the title there.",
    searchUrl: (q) => `https://www.primevideo.com/search/ref=atv_nb_sr?phrase=${q}`,
  },
  {
    name: "Tubi",
    description: "Free, ad-supported licensed streaming — search for the title there.",
    searchUrl: (q) => `https://tubitv.com/search/${q}`,
  },
];

/** Outbound links to licensed services for this anime's title. */
export function officialWatchLinks(anime: Anime): VideoSource[] {
  const q = encodeURIComponent(anime.title_english ?? anime.title);
  return OFFICIAL_SERVICES.map((s) => ({
    id: `official-${anime.mal_id}-${s.name.toLowerCase().replace(/\s+/g, "-")}`,
    kind: "official-link" as const,
    name: s.name,
    description: s.description,
    url: s.searchUrl(q),
  }));
}

/** Every source kind ANIMYRA uses, for the /sources page. */
export function allSourceKinds(): { kind: VideoSourceKind; title: string; body: string }[] {
  return [
    {
      kind: "trailer",
      title: "Official trailers",
      body: "The trailer Jikan or AniList lists for an anime, embedded from YouTube with youtube-nocookie. Trailers are promotional material the rights holder published themselves.",
    },
    {
      kind: "demo-stream",
      title: "Demo test streams",
      body: "Public HLS test streams (Mux, Blender open movies, Apple BipBop) used only to prove the player works. They are not anime episodes, and the watch page says so on every screen.",
    },
    {
      kind: "official-link",
      title: "Official watch links",
      body: "Plain links out to Crunchyroll, Netflix, Hulu, HIDIVE, Prime Video and Tubi, where the licensed episode plays on the service that licensed it. ANIMYRA never embeds, mirrors, downloads or re-hosts episode video.",
    },
  ];
}
