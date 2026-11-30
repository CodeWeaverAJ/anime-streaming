// Shared helper for the /api/anime/* Route Handlers.
// The browser never talks to Jikan / AniList directly any more — it only
// calls these routes, and the server fetches the upstream APIs (see
// src/lib/jikan.ts / src/lib/anilist.ts). Responses carry a Cache-Control
// header so Vercel's CDN caches them per URL, on top of Next's route
// `revalidate` (see each route.ts).

export function apiJson(data: unknown, sMaxAge: number): Response {
  return Response.json(data, {
    headers: {
      "Cache-Control": `public, max-age=60, s-maxage=${sMaxAge}, stale-while-revalidate=86400`,
    },
  });
}

export function limitParam(url: URL, fallback: number, max = 50): number {
  const n = Number(url.searchParams.get("limit") ?? fallback);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}
