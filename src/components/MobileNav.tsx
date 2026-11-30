"use client";

import Link from "next/link";

// Mobile bottom nav (Phase 1): Home, Explore, Schedule, My Library, Profile.
// Desktop uses the top Navbar; this bar is mobile-only.
export default function MobileNav() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-[#25283a] bg-[#080910]/95 backdrop-blur md:hidden">
      <div className="grid grid-cols-5 text-center text-[11px] font-semibold text-[#94a3b8]">
        <Link href="/" className="py-3 hover:text-white">🏠<span className="block">Home</span></Link>
        <Link href="/browse" className="py-3 hover:text-white">🔍<span className="block">Explore</span></Link>
        <Link href="/schedule" className="py-3 hover:text-white">📅<span className="block">Schedule</span></Link>
        <Link href="/watchlist" className="py-3 hover:text-white">📚<span className="block">My Library</span></Link>
        <Link href="/profile" className="py-3 hover:text-white">👤<span className="block">Profile</span></Link>
      </div>
    </nav>
  );
}
