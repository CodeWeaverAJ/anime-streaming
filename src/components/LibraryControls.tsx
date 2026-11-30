// Library controls — Phase 4: status picker, episode progress stepper and
// favourite toggle for one anime. Used on the detail page. Writes go
// through src/lib/library.ts, so they land in Supabase when signed in
// and in localStorage when signed out.
"use client";

import {
  LIBRARY_STATUSES,
  setLibraryProgress,
  setLibraryStatus,
  toggleLibraryFavorite,
  useLibraryItem,
  type LibraryStatus,
} from "@/lib/library";

export default function LibraryControls({ malId }: { malId: number }) {
  const item = useLibraryItem(malId);
  if (!item) return null;

  const max = item.total_episodes ?? null;

  return (
    <div className="mt-4 rounded-xl border border-[#25283a] bg-[#111321] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-[#94a3b8]" htmlFor={`status-${malId}`}>
          Status
        </label>
        <select
          id={`status-${malId}`}
          value={item.status}
          onChange={(e) => void setLibraryStatus(malId, e.target.value as LibraryStatus)}
          className="rounded-lg border border-[#25283a] bg-[#191d30] px-3 py-2 text-sm text-white outline-none focus:border-[#8b5cf6]"
        >
          {LIBRARY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void toggleLibraryFavorite(malId)}
          aria-pressed={item.is_favorite}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${
            item.is_favorite ? "bg-amber-500/20 text-amber-300" : "bg-[#191d30] text-zinc-300 hover:bg-zinc-700"
          }`}
        >
          {item.is_favorite ? "★ Favourite" : "☆ Favourite"}
        </button>
      </div>

      <div className="mt-4">
        <div className="flex items-center gap-3">
          <span className="text-sm text-[#94a3b8]">Progress</span>
          <button
            type="button"
            aria-label="Decrease episode progress"
            onClick={() => void setLibraryProgress(malId, item.progress - 1)}
            disabled={item.progress <= 0}
            className="rounded-lg bg-[#191d30] px-3 py-1.5 text-sm font-bold text-white disabled:opacity-40"
          >
            −
          </button>
          <span className="min-w-16 text-center text-sm font-semibold text-white">
            {item.progress}
            {max ? ` / ${max}` : " ep"}
          </span>
          <button
            type="button"
            aria-label="Increase episode progress"
            onClick={() => void setLibraryProgress(malId, item.progress + 1)}
            disabled={max != null && item.progress >= max}
            className="rounded-lg bg-[#191d30] px-3 py-1.5 text-sm font-bold text-white disabled:opacity-40"
          >
            +
          </button>
        </div>
        {max != null && max > 0 && (
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#191d30]">
            <div
              className="h-full rounded-full bg-[#8b5cf6] transition-all"
              style={{ width: `${Math.min(100, (item.progress / max) * 100)}%` }}
            />
          </div>
        )}
        <p className="mt-2 text-xs text-[#94a3b8]">
          Progress is saved to your account when signed in, otherwise in this browser.
        </p>
      </div>
    </div>
  );
}
