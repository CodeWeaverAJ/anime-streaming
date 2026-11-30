# ANIMYRA — Premium Anime Discovery Platform (Phase 1)

A learning anime site built with **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 +
Framer Motion + Supabase JS client + hls.js**. Not a public business, no pirated content.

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
| `/` | Homepage — hero (trending this season), Top Anime grid, This Season grid. Data from Jikan, fetched **in the browser** (client component). |
| `/browse` | Search by title + genre filter, via Jikan `/anime?q=…&genres=…`. Navbar search lands here too. |
| `/anime/[id]` | Detail page — score, rank, episodes, status, genres, synopsis, watchlist button, "More like this". |
| `/watch/[id]` | HLS player (hls.js) with Auto / 720p / 1080p etc. quality selector + 4 demo streams to switch between. |
| `/watchlist` | Your saved anime (localStorage for now). |

## Data — Jikan API

All anime data comes from the free public **Jikan API** (`https://api.jikan.moe/v4`,
MyAnimeList data, no key needed). Fetching is client-side on purpose: the VM/server
egress cannot reliably reach `api.jikan.moe`, but a real browser can.

If Jikan is down or rate-limits (429), every page falls back to built-in sample data
(`src/lib/jikan.ts` → `MOCK_ANIME`) and shows an amber notice instead of breaking.
Jikan's own rate limit is ~3 req/sec — the homepage fires 2 requests in parallel.

## Video — legal test streams only

The watch page plays **only legal public test HLS streams** (see `src/lib/demo-streams.ts`):
Mux test stream, Blender open movies Sintel / Tears of Steel, Apple BipBop.
These are NOT anime episodes. No episode sites are scraped, no Puppeteer/Playwright,
no auto-upload, no pirated links.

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

## Supabase — stub (needs AJ's keys)

`src/lib/supabase.ts` creates a client **only** when env vars are set. No real
project exists yet and no keys are committed.

1. Create a free project at https://supabase.com/dashboard
2. `cp .env.example .env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` +
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Restart `npm run dev` — the navbar badge flips to "● Supabase"

Until then the watchlist is stored in the browser (`localStorage`, see
`src/lib/watchlist.ts`). The next step would be a `watchlist` table
`(user_id, mal_id, title, image_url)` + Supabase Auth — the UI already talks
only to `src/lib/watchlist.ts`, so that swap is one file.

## AI — stub only

"More like this" on the detail page is a genre-similarity ranking
(`src/lib/recommendations.ts`): most shared genres first, then highest score.
No OpenAI key, no chatbot yet. A real recommender can replace that one function later.

## Stack / versions (verified)

- Next.js 16.4.6, React 19.3.0, TypeScript 5, Tailwind CSS 4.3.3
- framer-motion 14.14.0, @supabase/supabase-js 2.119.2, hls.js 1.7.4
