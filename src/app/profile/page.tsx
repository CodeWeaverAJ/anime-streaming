export default function ProfilePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">Profile</h1>
      <p className="mt-2 text-sm leading-relaxed text-[#94a3b8]">
        Sign-in is coming in a later phase — email and password registration, optional
        Google sign-in, and a private profile with your watchlist, favourites, history
        and progress synced in Supabase. In Phase 1 your library is stored in your
        browser only; see My Library.
      </p>
    </div>
  );
}
