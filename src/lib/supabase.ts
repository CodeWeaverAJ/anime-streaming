// Supabase client — browser side.
// Created only when NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY
// are set (see .env.example). Used for Auth and for the DB-backed library
// (src/lib/library.ts, tables in supabase/user-library.sql). When the keys
// are missing `supabase` is null and the library falls back to localStorage
// (see src/lib/library.ts) — the app never breaks without keys.
// The service-role key is SERVER ONLY (src/lib/supabase-cache.ts) and is
// never used here.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  url && anonKey && url.startsWith("http") && !url.includes("placeholder")
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url as string, anonKey as string)
  : null;
