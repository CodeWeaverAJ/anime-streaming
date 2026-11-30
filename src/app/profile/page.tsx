// Profile — Phase 4: real Supabase Auth (email/password + Google where
// the provider is enabled), profile display name, and library stats.
// When Supabase is not configured the page says so honestly and the
// library stays in the browser (see src/lib/library.ts).
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { LIBRARY_STATUSES, useLibrary } from "@/lib/library";

export default function ProfilePage() {
  const auth = useAuth();
  const { items } = useLibrary();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Probe: does the user_library table exist? If the SQL was never run,
  // library writes fail silently — warn instead of losing data.
  const [libraryReady, setLibraryReady] = useState<boolean | null>(null);
  useEffect(() => {
    if (!auth.user || !supabase) return;
    supabase
      .from("user_library")
      .select("mal_id", { count: "exact", head: true })
      .limit(1)
      .then(({ error: probeError }) => setLibraryReady(!probeError));
  }, [auth.user]);

  const counts = LIBRARY_STATUSES.map((s) => ({
    status: s,
    n: items.filter((i) => i.status === s).length,
  }));
  const favourites = items.filter((i) => i.is_favorite).length;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    if (mode === "signup") {
      const r = await auth.signUp(email.trim(), password);
      if (r.error) setError(r.error);
      else if (r.needsConfirmation)
        setMessage("Account created — check your inbox for the confirmation email, then sign in.");
      else setMessage("Account created and signed in.");
    } else {
      const r = await auth.signIn(email.trim(), password);
      if (r.error) setError(r.error);
      else setMessage("Signed in.");
    }
    setBusy(false);
  }

  async function google() {
    setError(null);
    const r = await auth.signInWithGoogle();
    if (r.error) setError(r.error);
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const r = await auth.setDisplayName(name);
    if (r.error) setError(r.error);
    else setMessage("Display name saved.");
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="mx-auto max-w-3xl px-4 pb-16">
        <h1 className="mt-8 text-3xl font-extrabold text-white">Profile</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#94a3b8]">
          Sign-in is not configured yet — add your Supabase URL and anon key to .env.local
          (see .env.example) or to Vercel&apos;s Environment Variables, then redeploy. Until
          then your library is stored in this browser only; see My Library.
        </p>
      </div>
    );
  }

  if (auth.loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 pb-16">
        <h1 className="mt-8 text-3xl font-extrabold text-white">Profile</h1>
        <p className="mt-10 text-center text-[#94a3b8]">Checking your session…</p>
      </div>
    );
  }

  if (!auth.user) {
    return (
      <div className="mx-auto max-w-3xl px-4 pb-16">
        <h1 className="mt-8 text-3xl font-extrabold text-white">Profile</h1>
        <p className="mt-1 text-sm text-[#94a3b8]">
          Create an account or sign in to sync your library, progress and favourites across
          devices. Your library stays in this browser until you sign in.
        </p>

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => setMode("signin")}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${mode === "signin" ? "bg-[#8b5cf6] text-white" : "bg-[#111321] text-zinc-300"}`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => setMode("signup")}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${mode === "signup" ? "bg-[#8b5cf6] text-white" : "bg-[#111321] text-zinc-300"}`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-[#25283a] bg-[#111321] p-6">
          <div>
            <label htmlFor="email" className="block text-sm text-[#94a3b8]">Email</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="mt-1 w-full rounded-lg border border-[#25283a] bg-[#191d30] px-3 py-2 text-sm text-white outline-none focus:border-[#8b5cf6]"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm text-[#94a3b8]">
              Password {mode === "signup" && <span className="text-xs">(at least 6 characters)</span>}
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className="mt-1 w-full rounded-lg border border-[#25283a] bg-[#191d30] px-3 py-2 text-sm text-white outline-none focus:border-[#8b5cf6]"
            />
          </div>
          {error && <p className="rounded-lg border border-red-900 bg-red-950 px-3 py-2 text-sm text-red-200">{error}</p>}
          {message && <p className="rounded-lg border border-emerald-900 bg-emerald-950 px-3 py-2 text-sm text-emerald-200">{message}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-[#8b5cf6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#7c3aed] disabled:opacity-50"
          >
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => void google()}
          className="mt-4 w-full rounded-lg border border-[#25283a] bg-[#111321] px-4 py-2.5 text-sm font-semibold text-white hover:border-[#8b5cf6]"
        >
          Continue with Google
        </button>
        <p className="mt-2 text-xs text-[#94a3b8]">
          Google sign-in works only if the Google provider is enabled in the Supabase
          dashboard (Authentication → Providers → Google). Email sign-in always works.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">Profile</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">Signed in as {auth.user.email}</p>

      {libraryReady === false && (
        <p className="mt-4 rounded-lg border border-amber-900 bg-amber-950 px-3 py-2 text-sm text-amber-200">
          Your library table is not set up yet — run{" "}
          <code className="font-mono">supabase/user-library.sql</code> from the GitHub repo in
          the Supabase SQL Editor, otherwise your library will not save to your account.
        </p>
      )}

      <form onSubmit={saveName} className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-[#25283a] bg-[#111321] p-6">
        <div className="min-w-48 flex-1">
          <label htmlFor="display-name" className="block text-sm text-[#94a3b8]">Display name</label>
          <input
            id="display-name"
            type="text"
            value={name}
            placeholder={auth.displayName ?? "Your name"}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#25283a] bg-[#191d30] px-3 py-2 text-sm text-white outline-none focus:border-[#8b5cf6]"
          />
        </div>
        <button type="submit" className="rounded-lg bg-[#8b5cf6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7c3aed]">
          Save name
        </button>
      </form>
      {message && <p className="mt-3 rounded-lg border border-emerald-900 bg-emerald-950 px-3 py-2 text-sm text-emerald-200">{message}</p>}
      {error && <p className="mt-3 rounded-lg border border-red-900 bg-red-950 px-3 py-2 text-sm text-red-200">{error}</p>}

      <section className="mt-6 rounded-xl border border-[#25283a] bg-[#111321] p-6">
        <h2 className="text-lg font-bold text-white">Your library</h2>
        <ul className="mt-3 space-y-1 text-sm text-zinc-300">
          {counts.map((c) => (
            <li key={c.status} className="flex justify-between">
              <span>{c.status}</span>
              <span className="font-semibold text-white">{c.n}</span>
            </li>
          ))}
          <li className="flex justify-between">
            <span>Favourites</span>
            <span className="font-semibold text-white">{favourites}</span>
          </li>
          <li className="flex justify-between border-t border-[#25283a] pt-1">
            <span>Total</span>
            <span className="font-semibold text-white">{items.length}</span>
          </li>
        </ul>
        <Link href="/watchlist" className="mt-4 inline-block rounded-lg bg-[#8b5cf6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7c3aed]">
          Open My Library →
        </Link>
      </section>

      <button
        type="button"
        onClick={() => void auth.signOut()}
        className="mt-6 rounded-lg border border-[#25283a] bg-[#111321] px-4 py-2 text-sm font-semibold text-white hover:border-red-500"
      >
        Sign out
      </button>
    </div>
  );
}
