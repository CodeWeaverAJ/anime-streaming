"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import type { Anime } from "@/lib/jikan";
import { rememberAnime } from "@/lib/anime-cache";
import WatchlistButton from "./WatchlistButton";
import { CardBody, CardContainer, CardItem } from "./ui/3d-card";

export default function AnimeCard({ anime, index = 0 }: { anime: Anime; index?: number }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.4) }}
      className="group overflow-hidden rounded-xl border border-[#25283a] bg-[#111321] transition hover:border-[#8b5cf6]/60"
    >
      <Link href={`/anime/${anime.mal_id}`} className="block" onClick={() => rememberAnime(anime)}>
        {/* Aceternity 3D tilt on the poster only. The stock CardContainer /
            CardBody carry py-20 and h-96 w-96 — overridden here via
            tailwind-merge so the card keeps its grid size. */}
        <CardContainer containerClassName="block py-0" className="block w-full">
          <CardBody className="h-auto w-full">
            <CardItem translateZ={40} className="block w-full">
              <div className="relative aspect-[3/4] overflow-hidden bg-[#191d30]">
                {/* plain <img>: avoids next/image remote-pattern config for MAL CDN */}
                <img
                  src={anime.images.jpg.image_url}
                  alt={anime.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
                {anime.score != null && (
                  <span className="absolute left-2 top-2 rounded bg-black/75 px-2 py-0.5 text-xs font-bold text-amber-300">
                    ★ {anime.score.toFixed(2)}
                  </span>
                )}
              </div>
            </CardItem>
          </CardBody>
        </CardContainer>
        <div className="p-3">
          <h3 className="line-clamp-2 min-h-10 text-sm font-semibold text-white group-hover:text-violet-300">
            {anime.title_english ?? anime.title}
          </h3>
          <p className="mt-1 truncate text-xs text-[#94a3b8]">
            {(anime.genres ?? []).map((g) => g.name).join(" · ") || anime.type || "Anime"}
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            {anime.year ?? "—"} · {anime.episodes ? `${anime.episodes} eps` : "—"} · {anime.status ?? ""}
          </p>
        </div>
      </Link>
      <div className="px-3 pb-3">
        <WatchlistButton anime={anime} compact />
      </div>
    </motion.article>
  );
}
