// Supabase Auth — Phase 4 (accounts).
// Wraps the client from src/lib/supabase.ts. When no keys are configured
// (supabase === null) every helper reports "not configured" and the UI
// falls back to the localStorage library — the app never breaks.
// Google sign-in works only if the Google provider is enabled in the
// Supabase dashboard (Authentication -> Providers -> Google); otherwise
// Supabase returns an error which the UI shows honestly.

"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export interface AuthState {
  configured: boolean;
  loading: boolean;
  user: User | null;
  session: Session | null;
}

export function useAuth(): AuthState & {
  signUp: (email: string, password: string) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  setDisplayName: (name: string) => Promise<{ error: string | null }>;
  displayName: string | null;
} {
  const [state, setState] = useState<AuthState>({
    configured: supabase !== null,
    loading: supabase !== null,
    user: null,
    session: null,
  });
  const [displayName, setDisplayNameState] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setState({ configured: true, loading: false, user: data.session?.user ?? null, session: data.session });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ configured: true, loading: false, user: session?.user ?? null, session });
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Load the profile display name whenever the user changes.
  useEffect(() => {
    if (!supabase || !state.user) {
      setDisplayNameState(null);
      return;
    }
    let cancelled = false;
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", state.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setDisplayNameState(data?.display_name ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [state.user]);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: "Supabase is not configured.", needsConfirmation: false };
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message, needsConfirmation: false };
    // Email confirmation ON (default): no session until the user clicks
    // the link in their inbox. Confirmation OFF: session comes back at once.
    return { error: null, needsConfirmation: !data.session };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: "Supabase is not configured." };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return { error: "Supabase is not configured." };
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/profile` },
    });
    return { error: error ? error.message : null };
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
  }, []);

  const setDisplayName = useCallback(
    async (name: string) => {
      if (!supabase || !state.user) return { error: "Not signed in." };
      const { error } = await supabase.from("profiles").upsert({
        id: state.user.id,
        display_name: name.trim() || null,
      });
      if (!error) setDisplayNameState(name.trim() || null);
      return { error: error ? error.message : null };
    },
    [state.user],
  );

  return { ...state, signUp, signIn, signInWithGoogle, signOut, setDisplayName, displayName };
}
