// Supabase stub — LEARNING PROJECT ONLY.
// No real project is created here and no real keys are committed.
// To wire it up later:
//   1. Create a free project at https://supabase.com/dashboard
//   2. Copy .env.example to .env.local and fill in your URL + anon key
//   3. Restart `npm run dev`
// Until then `supabase` is null and the watchlist stays in localStorage
// (see src/lib/watchlist.ts). The app never breaks without keys.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  url && anonKey && url.startsWith("http") && !url.includes("placeholder")
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url as string, anonKey as string)
  : null;
