"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import AnimeCard from "@/components/AnimeCard";
import WatchlistButton from "@/components/WatchlistButton";
import {
  getGenres,
  searchAnimePaged,
  searchAnimeSuggestions,
  type Anime,
  type AnimeGenre,
  type ExploreFilters,
} from "@/lib/api-client";
import { describeParsed, parseNaturalSearch } from "@/lib/nl-search";

const TYPES = ["TV", "Movie", "OVA", "ONA", "Special"];
const STATUSES = ["Airing", "Finished", "Upcoming"];
const SEASONS = ["winter", "spring", "summer", "fall"];
const SORTS: { value: string; label: string }[] = [
  { value: "score", label: "Score" },
  { value: "popularity", label: "Popularity" },
  { value: "newest", label: "Newest" },
  { value: "title", label: "Title A–Z" },
];
const MIN_SCORES = [0, 5, 6, 7, 8, 9];
const YEARS: number[] = [];
for (let y = new Date().getFullYear() + 1; y >= 1990; y--) YEARS.push(y);
const PAGE_SIZE = 24;

const selectCls =
  "w-full rounded-lg border border-[#25283a] bg-[#111321] px-3 py-2.5 text-sm text-white outline-none focus:border-[#8b5cf6]";
const labelCls = "mb-1 block text-xs font-semibold uppercase tracking-wider text-[#94a3b8]";

function emptyFilters(): ExploreFilters {
  return { q: "", genreIds: [], sort: "score" };
}

function BrowseInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") ?? "";
  const initialGenre = searchParams.get("genre") ? Number(searchParams.get("genre")) : undefined;

  const [filters, setFilters] = useState<ExploreFilters>(() => {
    const f = emptyFilters();
    f.q = initialQ;
    if (initialGenre) f.genreIds = [initialGenre];
    return f;
  });
  const [queryInput, setQueryInput] = useState(initialQ);
  const [studioInput, setStudioInput] = useState("");
  const [suggestions, setSuggestions] = useState<Anime[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [genres, setGenres] = useState<AnimeGenre[]>([]);
  const [results, setResults] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromMock, setFromMock] = useState(false);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [showFilters, setShowFilters] = useState(false);
  const [nlInput, setNlInput] = useState("");
  const [nlNote, setNlNote] = useState<string | null>(null);
  const requestId = useRef(0);
  const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const runSearch = useCallback(async (f: ExploreFilters, p: number) => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const r = await searchAnimePaged(f, p, PAGE_SIZE);
      if (requestId.current !== id) return;
      setResults(r.data);
      setFromMock(r.fromMock);
      setHasNext(r.hasNextPage);
      setTotal(r.total);
    } catch {
      if (requestId.current !== id) return;
      setResults([]);
      setFromMock(true);
      setHasNext(false);
      setTotal(0);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, []);

  // Initial load + every applied filter / page change.
  useEffect(() => {
    runSearch(filters, page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, page]);

  useEffect(() => {
    getGenres().then(setGenres).catch(() => setGenres([]));
  }, []);

  // Studio is applied after the user stops typing, so one search runs
  // per studio name instead of one per keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      const v = studioInput.trim();
      if ((filters.studio ?? "") !== v) {
        setPage(1);
        setFilters((f) => ({ ...f, studio: v || undefined }));
      }
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studioInput]);
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const onQueryChange = (value: string) => {
    setQueryInput(value);
    if (suggestTimer.current) clearTimeout(suggestTimer.current);
    if (value.trim().length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    suggestTimer.current = setTimeout(async () => {
      const s = await searchAnimeSuggestions(value).catch(() => []);
      setSuggestions(s);
      setShowSuggestions(true);
    }, 350);
  };

  const applyQuery = (value: string) => {
    setShowSuggestions(false);
    setPage(1);
    setFilters((f) => ({ ...f, q: value.trim() }));
  };

  const updateFilter = <K extends keyof ExploreFilters>(key: K, value: ExploreFilters[K]) => {
    setPage(1);
    setFilters((f) => ({ ...f, [key]: value }));
  };

  const toggleGenre = (id: number) => {
    setPage(1);
    setFilters((f) => {
      const list = f.genreIds ?? [];
      return {
        ...f,
        genreIds: list.includes(id) ? list.filter((g) => g !== id) : [...list, id],
      };
    });
  };

  const clearAll = () => {
    setQueryInput("");
    setStudioInput("");
    setNlInput("");
    setNlNote(null);
    setSuggestions([]);
    setShowSuggestions(false);
    setPage(1);
    setFilters(emptyFilters());
  };

  // Natural-language search: "sad romance anime with time travel" ->
  // filters. The parsed result is shown so the user sees what was used.
  const applyNatural = () => {
    const parsed = parseNaturalSearch(nlInput);
    setNlNote(describeParsed(parsed));
    if (!parsed.understood.length) return;
    setPage(1);
    setFilters((prev) => ({
      ...emptyFilters(),
      ...parsed.filters,
      q: parsed.filters.q ?? prev.q,
      genreIds: parsed.filters.genreIds ?? prev.genreIds,
      sort: parsed.filters.sort ?? prev.sort,
    }));
  };

  const activeChips: { label: string; clear: () => void }[] = [];
  if (filters.q) activeChips.push({ label: `“${filters.q}”`, clear: () => { setQueryInput(""); updateFilter("q", ""); } });
  (filters.genreIds ?? []).forEach((id) => {
    const g = genres.find((x) => x.mal_id === id);
    if (g) activeChips.push({ label: g.name, clear: () => toggleGenre(id) });
  });
  if (filters.year) activeChips.push({ label: String(filters.year), clear: () => updateFilter("year", undefined) });
  if (filters.season) activeChips.push({ label: `${filters.season} ${filters.year ?? new Date().getFullYear()}`, clear: () => updateFilter("season", undefined) });
  if (filters.type) activeChips.push({ label: filters.type, clear: () => updateFilter("type", undefined) });
  if (filters.status) activeChips.push({ label: filters.status, clear: () => updateFilter("status", undefined) });
  if (filters.minScore != null && filters.minScore > 0) activeChips.push({ label: `★ ${filters.minScore}+`, clear: () => updateFilter("minScore", undefined) });
  if (filters.studio) activeChips.push({ label: `Studio: ${filters.studio}`, clear: () => { setStudioInput(""); updateFilter("studio", undefined); } });
  if (filters.sort && filters.sort !== "score") {
    const s = SORTS.find((x) => x.value === filters.sort);
    if (s) activeChips.push({ label: `Sort: ${s.label}`, clear: () => updateFilter("sort", "score") });
  }

  const goPage = (p: number) => {
    if (p < 1 || (p > page && !hasNext)) return;
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">Explore Anime</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">Search powered by Jikan and AniList.</p>

      {/* Search + autocomplete */}
      <div ref={searchBoxRef} className="relative mt-6">
        <form
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            applyQuery(queryInput);
          }}
        >
          <input
            value={queryInput}
            onChange={(e) => onQueryChange(e.target.value)}
            onFocus={() => suggestions.length && setShowSuggestions(true)}
            placeholder="Search by title…"
            aria-label="Search by title"
            autoComplete="off"
            className="flex-1 rounded-lg border border-[#25283a] bg-[#111321] px-3 py-2.5 text-sm text-white placeholder-[#94a3b8] outline-none focus:border-[#8b5cf6]"
          />
          <button type="submit" className="rounded-lg bg-[#8b5cf6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7c3aed]">
            Search
          </button>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className="rounded-lg border border-[#25283a] bg-[#111321] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#191d30]"
          >
            {showFilters ? "Hide filters ▲" : "Filters ▼"}
          </button>
        </form>
        {showSuggestions && suggestions.length > 0 && (
          <ul className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-[#25283a] bg-[#111321] shadow-xl">
            {suggestions.map((s) => (
              <li key={s.mal_id}>
                <button
                  type="button"
                  onClick={() => router.push(`/anime/${s.mal_id}`)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-[#191d30]"
                >
                  <img src={s.images.jpg.image_url} alt="" className="h-10 w-8 shrink-0 rounded object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-white">{s.title_english ?? s.title}</span>
                    <span className="block text-xs text-[#94a3b8]">
                      {s.score != null ? `★ ${s.score.toFixed(2)} · ` : ""}
                      {s.year ?? "—"} · {s.type ?? "Anime"}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Natural-language search */}
      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          applyNatural();
        }}
      >
        <input
          value={nlInput}
          onChange={(e) => setNlInput(e.target.value)}
          placeholder="Describe it — e.g. “sad romance anime with time travel”"
          aria-label="Describe what you want to watch"
          className="flex-1 rounded-lg border border-[#25283a] bg-[#111321] px-3 py-2.5 text-sm text-white placeholder-[#94a3b8] outline-none focus:border-[#8b5cf6]"
        />
        <button type="submit" className="rounded-lg bg-[#22d3ee] px-5 py-2.5 text-sm font-semibold text-black hover:bg-cyan-300">
          Find it
        </button>
      </form>
      {nlNote && <p className="mt-2 text-xs text-[#94a3b8]">{nlNote}</p>}

      {/* Filters */}
      {showFilters && (
        <section className="mt-4 rounded-xl border border-[#25283a] bg-[#111321] p-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className={labelCls} htmlFor="f-year">Year</label>
              <select
                id="f-year"
                value={filters.year ?? ""}
                onChange={(e) => updateFilter("year", e.target.value ? Number(e.target.value) : undefined)}
                className={selectCls}
              >
                <option value="">All years</option>
                {YEARS.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="f-season">Season</label>
              <select
                id="f-season"
                value={filters.season ?? ""}
                onChange={(e) => updateFilter("season", e.target.value || undefined)}
                className={selectCls}
              >
                <option value="">All seasons</option>
                {SEASONS.map((s) => (
                  <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-[#94a3b8]">Season uses the year above, or this year if none is picked.</p>
            </div>
            <div>
              <label className={labelCls} htmlFor="f-type">Type</label>
              <select
                id="f-type"
                value={filters.type ?? ""}
                onChange={(e) => updateFilter("type", e.target.value || undefined)}
                className={selectCls}
              >
                <option value="">All types</option>
                {TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="f-status">Status</label>
              <select
                id="f-status"
                value={filters.status ?? ""}
                onChange={(e) => updateFilter("status", e.target.value || undefined)}
                className={selectCls}
              >
                <option value="">Any status</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="f-score">Minimum score</label>
              <select
                id="f-score"
                value={filters.minScore ?? 0}
                onChange={(e) => updateFilter("minScore", Number(e.target.value) || undefined)}
                className={selectCls}
              >
                {MIN_SCORES.map((s) => (
                  <option key={s} value={s}>{s === 0 ? "Any score" : `${s}.0+`}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="f-sort">Sort by</label>
              <select
                id="f-sort"
                value={filters.sort ?? "score"}
                onChange={(e) => updateFilter("sort", e.target.value)}
                className={selectCls}
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls} htmlFor="f-studio">Studio</label>
              <input
                id="f-studio"
                value={studioInput}
                onChange={(e) => setStudioInput(e.target.value)}
                placeholder="e.g. MAPPA, Kyoto Animation, ufotable"
                autoComplete="off"
                className="w-full rounded-lg border border-[#25283a] bg-[#080910] px-3 py-2.5 text-sm text-white placeholder-[#94a3b8] outline-none focus:border-[#8b5cf6]"
              />
              <p className="mt-1 text-[11px] text-[#94a3b8]">
                Studio search uses AniList only — neither Jikan nor AniList lets us filter a title list by studio name, so picking a studio switches the search to AniList.
              </p>
            </div>
          </div>

          <div className="mt-4">
            <span className={labelCls}>Genres — tap to add or remove</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {genres.length === 0 && <span className="text-xs text-[#94a3b8]">Loading genres…</span>}
              {genres.map((g) => {
                const active = (filters.genreIds ?? []).includes(g.mal_id);
                return (
                  <button
                    key={g.mal_id}
                    type="button"
                    onClick={() => toggleGenre(g.mal_id)}
                    aria-pressed={active}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? "border-[#8b5cf6] bg-[#8b5cf6] text-white"
                        : "border-[#25283a] bg-[#080910] text-[#94a3b8] hover:border-[#8b5cf6] hover:text-white"
                    }`}
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Active filter chips + clear all */}
      {activeChips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {activeChips.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={c.clear}
              title={`Remove ${c.label}`}
              className="rounded-full border border-[#8b5cf6]/60 bg-[#8b5cf6]/20 px-3 py-1 text-xs font-semibold text-white hover:bg-[#8b5cf6]/40"
            >
              {c.label} ×
            </button>
          ))}
          <button
            type="button"
            onClick={clearAll}
            className="rounded-full border border-[#25283a] px-3 py-1 text-xs font-semibold text-[#94a3b8] hover:text-white"
          >
            Clear all filters
          </button>
        </div>
      )}

      {fromMock && (
        <p className="mt-4 rounded-lg border border-amber-900 bg-amber-950 px-3 py-2 text-xs text-amber-200">
          Jikan and AniList are both unreachable right now — showing built-in sample data.
        </p>
      )}

      {/* Results header: count + grid/list toggle */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#94a3b8]">
          {loading
            ? "Searching…"
            : total != null
              ? `${total.toLocaleString()} result${total === 1 ? "" : "s"} · Page ${page}`
              : `${results.length} result${results.length === 1 ? "" : "s"} on this page · Page ${page}`}
        </p>
        <div className="flex overflow-hidden rounded-lg border border-[#25283a]" role="group" aria-label="View">
          <button
            type="button"
            onClick={() => setView("grid")}
            aria-pressed={view === "grid"}
            className={`px-3 py-1.5 text-xs font-semibold ${view === "grid" ? "bg-[#8b5cf6] text-white" : "bg-[#111321] text-[#94a3b8] hover:text-white"}`}
          >
            ▦ Grid
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            aria-pressed={view === "list"}
            className={`px-3 py-1.5 text-xs font-semibold ${view === "list" ? "bg-[#8b5cf6] text-white" : "bg-[#111321] text-[#94a3b8] hover:text-white"}`}
          >
            ☰ List
          </button>
        </div>
      </div>

      {loading ? (
        <p className="mt-10 text-center text-[#94a3b8]">Searching…</p>
      ) : results.length === 0 ? (
        <p className="mt-10 text-center text-[#94a3b8]">No anime found. Try a different title or filter.</p>
      ) : view === "grid" ? (
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {results.map((a, i) => (
            <AnimeCard key={a.mal_id} anime={a} index={i} />
          ))}
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {results.map((a) => (
            <article key={a.mal_id} className="flex gap-4 rounded-xl border border-[#25283a] bg-[#111321] p-3">
              <Link href={`/anime/${a.mal_id}`} className="shrink-0">
                <img src={a.images.jpg.image_url} alt={a.title} loading="lazy" className="h-36 w-24 rounded-lg object-cover" />
              </Link>
              <div className="min-w-0 flex-1">
                <Link href={`/anime/${a.mal_id}`} className="hover:text-violet-300">
                  <h3 className="text-base font-bold text-white">{a.title_english ?? a.title}</h3>
                </Link>
                <p className="mt-1 text-xs text-[#94a3b8]">
                  {a.score != null ? `★ ${a.score.toFixed(2)} · ` : ""}
                  {a.year ?? "—"} · {a.episodes ? `${a.episodes} eps` : "—"} · {a.status ?? ""} · {a.type ?? "Anime"}
                </p>
                <p className="mt-1 text-xs text-[#94a3b8]">{(a.genres ?? []).map((g) => g.name).join(" · ")}</p>
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#f8fafc]/80">{a.synopsis ?? "No synopsis available."}</p>
                <div className="mt-3 max-w-56">
                  <WatchlistButton anime={a} compact />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Pagination */}
      {!loading && results.length > 0 && (
        <div className="mt-8 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => goPage(page - 1)}
            disabled={page <= 1}
            className="rounded-lg border border-[#25283a] bg-[#111321] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[#191d30]"
          >
            ← Previous
          </button>
          <span className="text-sm text-[#94a3b8]">Page {page}</span>
          <button
            type="button"
            onClick={() => goPage(page + 1)}
            disabled={!hasNext}
            className="rounded-lg bg-[#8b5cf6] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[#7c3aed]"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<p className="mt-10 text-center text-[#94a3b8]">Loading…</p>}>
      <BrowseInner />
    </Suspense>
  );
}
