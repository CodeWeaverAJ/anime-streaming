"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getWatchlist } from "@/lib/watchlist";
import { isSupabaseConfigured } from "@/lib/supabase";

export default function Navbar() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(0);

  useEffect(() => {
    const update = () => setCount(getWatchlist().length);
    update();
    window.addEventListener("watchlist-changed", update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener("watchlist-changed", update);
      window.removeEventListener("storage", update);
    };
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
        <Link href="/" className="text-xl font-extrabold tracking-tight text-white">
          Anime<span className="text-violet-400">Stream</span>
          <span className="ml-2 rounded bg-zinc-800 px-1.5 py-0.5 align-middle text-[10px] font-medium text-zinc-400">
            learning project
          </span>
        </Link>
        <nav className="flex items-center gap-4 text-sm text-zinc-300">
          <Link href="/" className="hover:text-white">Home</Link>
          <Link href="/browse" className="hover:text-white">Browse</Link>
          <Link href="/watchlist" className="hover:text-white">
            Watchlist {count > 0 && <span className="ml-1 rounded-full bg-violet-600 px-2 py-0.5 text-xs text-white">{count}</span>}
          </Link>
        </nav>
        <form
          className="ml-auto flex min-w-0 flex-1 items-center gap-2 sm:max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`/browse?q=${encodeURIComponent(query.trim())}`);
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anime…"
            aria-label="Search anime"
            className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-violet-500"
          />
          <button type="submit" className="shrink-0 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-500">
            Search
          </button>
        </form>
        <span
          title={isSupabaseConfigured ? "Supabase connected" : "Supabase not configured — watchlist uses localStorage (see .env.example)"}
          className={`hidden rounded-full px-2 py-1 text-xs md:inline ${isSupabaseConfigured ? "bg-emerald-900 text-emerald-200" : "bg-zinc-800 text-zinc-400"}`}
        >
          {isSupabaseConfigured ? "● Supabase" : "○ Supabase off"}
        </span>
      </div>
    </header>
  );
}
