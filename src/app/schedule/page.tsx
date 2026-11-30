"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getAiringSchedule, type ScheduleEntry } from "@/lib/api-client";

// Phase 3 Schedule: real airing times from AniList (exact timestamps,
// Jikan JST broadcast times as fallback), with live countdown timers.
// Times are shown in the viewer's own timezone, detected in the browser.
function formatCountdown(airingAtSec: number, nowMs: number): string {
  const diff = airingAtSec * 1000 - nowMs;
  if (diff <= 0) return "Airing now";
  const totalMin = Math.floor(diff / 60000);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `in ${d}d ${h}h ${m}m`;
  if (h > 0) return `in ${h}h ${m}m`;
  return `in ${m}m`;
}

function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export default function SchedulePage() {
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [available, setAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedDay, setSelectedDay] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    getAiringSchedule(7).then((r) => {
      if (cancelled) return;
      setEntries(r.data);
      setAvailable(r.available);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  // Tick every 30s so countdowns stay live without re-fetching.
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const timeZone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? "local time",
    [],
  );

  const days = useMemo(() => {
    const map = new Map<string, { label: string; entries: ScheduleEntry[] }>();
    const today = new Date(nowMs);
    for (let i = 0; i < 7; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const key = localDayKey(d);
      const label =
        i === 0
          ? "Today"
          : i === 1
            ? "Tomorrow"
            : d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
      map.set(key, { label, entries: [] });
    }
    for (const e of entries) {
      const d = new Date(e.airingAt * 1000);
      const key = localDayKey(d);
      const bucket = map.get(key);
      if (bucket) bucket.entries.push(e);
    }
    return [...map.entries()].map(([key, v]) => ({ key, ...v }));
  }, [entries, nowMs]);

  useEffect(() => {
    if (!selectedDay && days.length) setSelectedDay(days[0].key);
  }, [days, selectedDay]);

  const shown = days.find((d) => d.key === selectedDay) ?? days[0];

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">Airing Schedule</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">
        When the next episodes air, shown in your timezone ({timeZone}). Countdowns update live.
      </p>

      {loading ? (
        <p className="mt-10 text-center text-[#94a3b8]">Loading schedule…</p>
      ) : !available || entries.length === 0 ? (
        <div className="mt-10 rounded-xl border border-[#25283a] bg-[#111321] p-8 text-center">
          <p className="text-zinc-300">The airing schedule is unavailable right now.</p>
          <p className="mt-2 text-sm text-[#94a3b8]">
            Both Jikan and AniList are unreachable from the server at the moment, so no real
            air times can be shown. Please try again later — no times are invented here.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Days">
            {days.map((d) => (
              <button
                key={d.key}
                role="tab"
                aria-selected={selectedDay === d.key}
                onClick={() => setSelectedDay(d.key)}
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  selectedDay === d.key
                    ? "bg-[#8b5cf6] text-white"
                    : "bg-[#111321] text-zinc-300 hover:bg-[#191d30]"
                }`}
              >
                {d.label}
                <span className="ml-1.5 text-xs opacity-80">({d.entries.length})</span>
              </button>
            ))}
          </div>

          {shown && shown.entries.length === 0 ? (
            <p className="mt-10 text-center text-[#94a3b8]">No episodes scheduled for {shown.label.toLowerCase()}.</p>
          ) : (
            shown && (
              <ul className="mt-6 space-y-3">
                {shown.entries.map((e) => {
                  const airDate = new Date(e.airingAt * 1000);
                  const time = airDate.toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit",
                  });
                  return (
                    <li
                      key={`${e.mal_id}-${e.airingAt}`}
                      className="flex items-center gap-4 rounded-xl border border-[#25283a] bg-[#111321] p-3"
                    >
                      <Link href={`/anime/${e.mal_id}`} className="shrink-0">
                        <img
                          src={e.image_url}
                          alt={e.title_english ?? e.title}
                          loading="lazy"
                          className="h-20 w-14 rounded-lg object-cover"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link href={`/anime/${e.mal_id}`} className="block truncate font-semibold text-white hover:text-violet-300">
                          {e.title_english ?? e.title}
                        </Link>
                        <p className="mt-0.5 text-xs text-[#94a3b8]">
                          {e.episode ? `Episode ${e.episode} · ` : ""}
                          {time}
                          {e.score != null ? ` · ★ ${e.score.toFixed(1)}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#8b5cf6]/20 px-3 py-1 text-xs font-semibold text-violet-200">
                        {formatCountdown(e.airingAt, nowMs)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )
          )}
        </>
      )}
    </div>
  );
}
