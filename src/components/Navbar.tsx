"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useLibrary } from "@/lib/library";
import { useNotifications } from "@/lib/notifications";
import { isSupabaseConfigured } from "@/lib/supabase";

export default function Navbar() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const { items } = useLibrary();
  const count = items.length;
  const { unread } = useNotifications();
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-50 border-b border-[#25283a] bg-[#080910]/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
        <Link href="/" className="text-xl font-extrabold tracking-tight text-white">
          ANIMYRA
          <span className="ml-2 hidden rounded bg-[#111321] px-1.5 py-0.5 align-middle text-[10px] font-medium text-[#94a3b8] sm:inline">
            Enter Another World
          </span>
        </Link>
        <nav className="hidden items-center gap-4 text-sm text-[#94a3b8] md:flex">
          <Link href="/" className="hover:text-white">Home</Link>
          <Link href="/browse" className="hover:text-white">Explore</Link>
          <Link href="/schedule" className="hover:text-white">Schedule</Link>
          <Link href="/movies" className="hover:text-white">Movies</Link>
          <Link href="/ai" className="hover:text-white">AI Discovery</Link>
          <Link href="/watchlist" className="hover:text-white">
            My Library {count > 0 && <span className="ml-1 rounded-full bg-[#8b5cf6] px-2 py-0.5 text-xs text-white">{count}</span>}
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
            className="min-w-0 flex-1 rounded-lg border border-[#25283a] bg-[#111321] px-3 py-2 text-sm text-white placeholder-[#94a3b8] outline-none focus:border-[#8b5cf6]"
          />
          <button type="submit" className="shrink-0 rounded-lg bg-[#8b5cf6] px-3 py-2 text-sm font-semibold text-white hover:bg-[#7c3aed]">
            Search
          </button>
        </form>
        <div className="hidden items-center gap-3 text-sm md:flex">
          <Link href="/notifications" className="relative text-[#94a3b8] hover:text-white" title="Notifications">
            🔔
            {unread > 0 && (
              <span className="absolute -right-2 -top-1.5 rounded-full bg-[#8b5cf6] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                {unread}
              </span>
            )}
          </Link>
          <Link href="/profile" className="rounded-full border border-[#25283a] bg-[#111321] px-3 py-1.5 text-[#f8fafc] hover:border-[#8b5cf6]" title={user ? `Signed in as ${user.email}` : "Profile — sign in"}>
            {user ? (user.email?.[0]?.toUpperCase() ?? "P") : "Profile"}
          </Link>
          <span
            title={isSupabaseConfigured ? "Supabase connected" : "Supabase not configured — library uses this browser only (see .env.example)"}
            className={`hidden rounded-full px-2 py-1 text-xs lg:inline ${isSupabaseConfigured ? "bg-emerald-900 text-emerald-200" : "bg-[#111321] text-[#94a3b8]"}`}
          >
            {isSupabaseConfigured ? "● Supabase" : "○ Supabase off"}
          </span>
        </div>
      </div>
    </header>
  );
}
