// GET /api/anime/schedule?days=7 — next airing episodes with exact times.
// Server-side: AniList AiringSchedule first (exact timestamps), Jikan
// /schedules fallback (JST broadcast times). Cached 10 min — air times
// change slowly, and the countdown is computed client-side from airingAt.
import { getAiringSchedule } from "@/lib/jikan";
import { apiJson } from "@/lib/api-response";

export const revalidate = 600;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const days = Math.min(Math.max(Number(url.searchParams.get("days") ?? "7") || 7, 1), 7);
  const r = await getAiringSchedule(days);
  return apiJson(r, 600);
}
