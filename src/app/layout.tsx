import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import MobileNav from "@/components/MobileNav";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ANIMYRA — Enter Another World",
  description: "ANIMYRA — a premium anime discovery platform: trending, seasonal, movies, your library, and AI recommendations. Data: Jikan / AniList. Video: legal public test streams only.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-[#080910] text-[#f8fafc]">
        <Navbar />
        <main className="flex-1 pb-20 md:pb-0">{children}</main>
        <footer className="border-t border-[#25283a] py-6 text-center text-xs text-[#94a3b8]">
          ANIMYRA — Enter Another World. Data: Jikan / AniList. Video: legal public
          test streams only. No copyrighted episodes are hosted, scraped, or linked.{" "}
          <Link href="/sources" className="text-violet-300 hover:text-violet-200">
            Video Sources
          </Link>
        </footer>
        <MobileNav />
      </body>
    </html>
  );
}
