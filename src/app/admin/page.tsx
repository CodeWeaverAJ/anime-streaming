// Admin dashboard — Phase 9, AJ only.
// The page asks /api/admin/stats with the signed-in session token; the
// route verifies the token with Supabase Auth and checks the email
// against ADMIN_EMAIL. Nothing here is decided client-side.
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import type { AdminStats } from "@/lib/supabase-cache";

type State =
  | { kind: "loading" }
  | { kind: "not-signed-in" }
  | { kind: "error"; message: string }
  | { kind: "ready"; stats: AdminStats & { admin: string; generatedAt: string } };

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (authLoading) return;
    if (!supabase || !user) {
      setState({ kind: "not-signed-in" });
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        if (!cancelled) setState({ kind: "not-signed-in" });
        return;
      }
      const res = await fetch("/api/admin/stats", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as { error?: string } & Record<string, unknown>;
      if (cancelled) return;
      if (!res.ok) {
        setState({ kind: "error", message: json.error ?? `Request failed (${res.status}).` });
        return;
      }
      setState({ kind: "ready", stats: json as unknown as AdminStats & { admin: string; generatedAt: string } });
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">Admin Dashboard</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">
        Restricted to the admin email set in ADMIN_EMAIL. Everything here is verified
        server-side from your Supabase session.
      </p>

      {state.kind === "loading" && <p className="mt-10 text-center text-[#94a3b8]">Checking your session…</p>}

      {state.kind === "not-signed-in" && (
        <div className="mt-8 rounded-xl border border-[#25283a] bg-[#111321] p-8 text-center">
          <p className="text-zinc-300">You are not signed in.</p>
          <Link href="/profile" className="mt-4 inline-block rounded-lg bg-[#8b5cf6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7c3aed]">
            Go to Profile to sign in →
          </Link>
        </div>
      )}

      {state.kind === "error" && (
        <div className="mt-8 rounded-xl border border-red-900 bg-red-950 p-6">
          <p className="font-semibold text-red-200">Access denied or not set up</p>
          <p className="mt-2 text-sm text-red-200/90">{state.message}</p>
          <p className="mt-3 text-xs text-red-200/70">
            Setup: set ADMIN_EMAIL to your email in .env.local and in Vercel&apos;s Environment
            Variables, make sure the Supabase service-role key is set, and sign in with that
            email on the Profile page.
          </p>
        </div>
      )}

      {state.kind === "ready" && (
        <>
          <p className="mt-6 text-sm text-zinc-300">
            Signed in as <span className="font-semibold text-white">{state.stats.admin}</span> ·{" "}
            <span className="text-[#94a3b8]">
              updated {new Date(state.stats.generatedAt).toLocaleString()}
            </span>
          </p>

          <section className="mt-6 rounded-xl border border-[#25283a] bg-[#111321] p-6">
            <h2 className="text-lg font-bold text-white">Site status</h2>
            <ul className="mt-3 space-y-1 text-sm text-zinc-300">
              <li className="flex justify-between">
                <span>Supabase cache</span>
                <span className="font-semibold text-white">{state.stats.cacheConfigured ? "Configured" : "Not configured"}</span>
              </li>
              <li className="flex justify-between">
                <span>Service-role key (cache writes + admin)</span>
                <span className="font-semibold text-white">{state.stats.serviceKeyConfigured ? "Configured" : "Not configured"}</span>
              </li>
              <li className="flex justify-between">
                <span>Registered profiles</span>
                <span className="font-semibold text-white">{state.stats.users.profiles ?? "—"}</span>
              </li>
              <li className="flex justify-between">
                <span>Library rows (all users)</span>
                <span className="font-semibold text-white">{state.stats.users.libraryRows ?? "—"}</span>
              </li>
            </ul>
          </section>

          <section className="mt-6 rounded-xl border border-[#25283a] bg-[#111321] p-6">
            <h2 className="text-lg font-bold text-white">Anime cache</h2>
            <p className="mt-1 text-xs text-[#94a3b8]">
              Rows are cached real results from Jikan / AniList. A count of — means the table
              is missing or unreadable — run supabase/anime-cache.sql in the SQL Editor.
            </p>
            <ul className="mt-3 space-y-2 text-sm text-zinc-300">
              {state.stats.cache.map((t) => (
                <li key={t.table} className="flex flex-wrap justify-between gap-2 border-b border-[#25283a] pb-2 last:border-0">
                  <span className="font-mono text-xs sm:text-sm">{t.table}</span>
                  <span>
                    <span className="font-semibold text-white">{t.rows ?? "—"}</span>
                    <span className="text-[#94a3b8]"> rows</span>
                    {t.latestFetchedAt && (
                      <span className="text-[#94a3b8]"> · latest {new Date(t.latestFetchedAt).toLocaleString()}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
