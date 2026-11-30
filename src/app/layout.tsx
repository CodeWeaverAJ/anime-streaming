import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AnimeStream — Learning Project",
  description: "A learning / portfolio anime site: Next.js, Jikan API, hls.js player, Supabase-ready watchlist. No pirated content.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-zinc-950 text-zinc-100">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-zinc-800 py-6 text-center text-xs text-zinc-500">
          AnimeStream — learning project. Data: Jikan / MyAnimeList API. Video: legal public
          test streams only. No copyrighted episodes are hosted, scraped, or linked.
        </footer>
      </body>
    </html>
  );
}
