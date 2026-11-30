# ANIMYRA — Premium Anime Discovery Platform

A learning anime site built with **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 +
Framer Motion + Supabase + hls.js**. Not a public business, no pirated content.
All phases of the original blueprint are built: discovery, schedule, accounts,
library, player, authorised video sources, AI discovery, notifications, admin.

## Run it

```bash
cd ~/workspace/anime-streaming
npm install   # only needed once / after pulling new deps
npm run dev   # http://localhost:3000
npm run build # production build check
npm start     # serve the production build
```

Node v24.22.1 / npm 10.9.4 verified. FFmpeg 8.1.2 is installed on this machine.

## Pages

| Route | What it does |
| --- | --- |
| `/` | Homepage — hero carousel, Trending, Continue Watching (from your library), Latest Episodes, Popular This Season, Top Rated, Recommended For You, Movies, Upcoming. |
| `/browse` | Explore — title search + autocomplete, multi-genre, year/season/type/status/min-score/sort, studio, grid/list, pagination. Plus a natural-language box (“sad romance anime with time travel”). |
| `/anime/[id]` | Detail — synopsis, score, trailer (official YouTube only), characters + voice actors, episode list, “More like this”, library controls, Where to Watch (licensed services). |
| `/watch/[id]` | Demo HLS player — quality, speed, PiP, shortcuts, resume, skip intro/outro demo markers, episode list, autoplay-next demo episode, progress saved to your library. |
| `/watchlist` | My Library — status tabs (Watching / Completed / Plan to Watch / On Hold / Dropped), favourites, progress, per-item controls. Synced to Supabase when signed in. |
| `/schedule` | Airing schedule — day tabs, live countdowns, times in your timezone. |
| `/movies` | Top anime movies. |
| `/ai` | AI Discovery — personal recommendations from your whole library, with reasons. |
| `/ai/assistant` | Rule-based assistant (no API key, no LLM) — recommendations, airing times, NL search. |
| `/notifications` | Airing alerts for your library + browser notification opt-in. |
| `/profile` | Sign up / sign in (email + Google where enabled), display name, library stats. |
| `/admin` | Admin dashboard — AJ only (ADMIN_EMAIL). Cache + site stats. |
| `/sources` | Video Sources — the only three authorised source kinds on the site. |

## Data — Jikan + AniList, server-side

All anime data comes from the free public **Jikan API** (`https://api.jikan.moe/v4`,
MyAnimeList data) with **AniList GraphQL** (`https://graphql.anilist.co`) as fallback —
both fetched **server-side** by the `/api/anime/*` Route Handlers, because the APIs
are intermittently unreachable from some browsers/networks. The browser only ever
calls our own `/api/anime/*` routes.

If both upstreams fail, every page falls back to built-in sample data
(`src/lib/jikan.ts` → `MOCK_ANIME`) and shows an amber notice instead of breaking.
Real results are cached in Supabase (`supabase/anime-cache.sql`) so they stay
available during an outage; the cache only fills when an upstream answers.

## Video — legal test streams only

The watch page plays **only legal public test HLS streams** (see `src/lib/demo-streams.ts`):
Mux test stream, Blender open movies Sintel / Tears of Steel, Apple BipBop.
These are NOT anime episodes. No episode sites are scraped, no Puppeteer/Playwright,
no auto-upload, no pirated links. Real episodes are reached only through outbound
links to licensed services (see `src/lib/video-sources.ts` and `/sources`).

### Play your OWN legal video as HLS (FFmpeg)

Convert a video you own / that is freely licensed to multi-quality HLS:

```bash
# 1. Make 720p + 480p renditions
ffmpeg -i input.mp4 -vf scale=1280:720 -c:v libx264 -c:a aac -hls_time 6 -hls_playlist_type vod out_720.m3u8
ffmpeg -i input.mp4 -vf scale=854:480  -c:v libx264 -c:a aac -hls_time 6 -hls_playlist_type vod out_480.m3u8

# 2. Master playlist (master.m3u8) pointing at both renditions, then host the
#    .m3u8 + .ts files on any static host / CDN and point HlsPlayer at that URL.
```

Then add your URL to `DEMO_STREAMS` in `src/lib/demo-streams.ts`, or pass it
directly to `<HlsPlayer src="https://your-host/your-video/master.m3u8" />`.

## Supabase — cache, auth, library

`cp .env.example .env.local` and fill in the values (also add them to Vercel →
Environment Variables, then redeploy):

- `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` — cache reads + Auth.
- `SUPABASE_SERVICE_ROLE_KEY` — server-only; cache writes + admin stats.
- `ADMIN_EMAIL` — the one email allowed into `/admin`.

Then run the SQL files in the Supabase SQL Editor (both are re-runnable):

- `supabase/anime-cache.sql` — 5 cache tables (lists, details, genres, characters, episodes).
- `supabase/user-library.sql` — `profiles` + `user_library` tables with RLS (own rows only).

Without keys the site still works: the library stays in the browser (localStorage),
auth shows a “not configured” note, and the cache is a no-op. Enable Email auth in
the Supabase dashboard (Authentication → Providers → Email); Google is optional —
if it is not enabled there, the Google button shows an honest error.

## AI — no API key

Recommendations are weighted similarity (`src/lib/recommendations.ts`): shared
genres/themes, same studio, score proximity, era, popularity — aggregated across
the whole library, with a reason per pick. Natural-language search
(`src/lib/nl-search.ts`) parses sentences into Explore filters. The assistant
(`/ai/assistant`) is rule-based keyword matching, and says so on the page.
No OpenAI key, no chatbot model, no embeddings.

## Stack / versions (verified)

- Next.js 16.4.6, React 19.3.0, TypeScript 5, Tailwind CSS 4.3.3
- framer-motion 14.14.0, @supabase/supabase-js 2.119.2, hls.js 1.7.4
