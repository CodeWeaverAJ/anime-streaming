"use client";

import { cn } from "@/lib/utils";
import Link from "next/link";
import React, { useEffect, useState } from "react";

export const InfiniteMovingCards = ({
  items,
  direction = "left",
  speed = "fast",
  pauseOnHover = true,
  className,
}: {
  items: {
    quote: string;
    name: string;
    title: string;
    // ANIMYRA adaptation: when `image` is set, the item renders as a
    // poster card (image + title + score) instead of a quote card.
    image?: string;
    score?: number | null;
    href?: string;
  }[];
  direction?: "left" | "right";
  speed?: "fast" | "normal" | "slow";
  pauseOnHover?: boolean;
  className?: string;
}) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const scrollerRef = React.useRef<HTMLUListElement>(null);
  // Manual drag: the marquee auto-scrolls slowly on its own (no arrows),
  // but the viewer can grab it and pull it either side. While dragging
  // the animation pauses and the strip follows the finger / mouse; on
  // release it eases back and the auto-scroll resumes.
  const [dragging, setDragging] = React.useState(false);
  const [dragOffset, setDragOffset] = React.useState(0);
  const dragStartX = React.useRef<number | null>(null);
  const marqueeDragged = React.useRef(false);

  useEffect(() => {
    addAnimation();
  }, []);
  const [start, setStart] = useState(false);
  function addAnimation() {
    if (containerRef.current && scrollerRef.current) {
      const scrollerContent = Array.from(scrollerRef.current.children);

      scrollerContent.forEach((item) => {
        const duplicatedItem = item.cloneNode(true);
        if (scrollerRef.current) {
          scrollerRef.current.appendChild(duplicatedItem);
        }
      });

      getDirection();
      getSpeed();
      setStart(true);
    }
  }
  const getDirection = () => {
    if (containerRef.current) {
      if (direction === "left") {
        containerRef.current.style.setProperty(
          "--animation-direction",
          "forwards",
        );
      } else {
        containerRef.current.style.setProperty(
          "--animation-direction",
          "reverse",
        );
      }
    }
  };
  const getSpeed = () => {
    if (containerRef.current) {
      if (speed === "fast") {
        containerRef.current.style.setProperty("--animation-duration", "20s");
      } else if (speed === "normal") {
        containerRef.current.style.setProperty("--animation-duration", "40s");
      } else {
        containerRef.current.style.setProperty("--animation-duration", "80s");
      }
    }
  };
  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        dragStartX.current = e.clientX;
        marqueeDragged.current = false;
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (dragStartX.current == null) return;
        const dx = e.clientX - dragStartX.current;
        if (Math.abs(dx) > 10) marqueeDragged.current = true;
        // Small pull in either direction — the strip is a loop, so a
        // short drag is enough to peek at the next / previous cards.
        setDragOffset(Math.max(-160, Math.min(160, dx)));
      }}
      onPointerUp={() => {
        dragStartX.current = null;
        setDragging(false);
        setDragOffset(0);
      }}
      onPointerLeave={() => {
        if (dragStartX.current == null) return;
        dragStartX.current = null;
        setDragging(false);
        setDragOffset(0);
      }}
      onClickCapture={(e) => {
        // A drag ending on a poster must not also open that anime.
        if (marqueeDragged.current) {
          e.preventDefault();
          e.stopPropagation();
          marqueeDragged.current = false;
        }
      }}
      style={{ transform: `translateX(${dragOffset}px)` }}
      className={cn(
        "scroller relative z-20 max-w-7xl touch-pan-y cursor-grab overflow-hidden select-none [mask-image:linear-gradient(to_right,transparent,white_20%,white_80%,transparent)]",
        dragging ? "cursor-grabbing" : "transition-transform duration-300 ease-out",
        className,
      )}
    >
      <ul
        ref={scrollerRef}
        style={{ animationPlayState: dragging ? "paused" : undefined }}
        className={cn(
          "flex w-max min-w-full shrink-0 flex-nowrap gap-4 py-4",
          start && "animate-scroll",
          pauseOnHover && "hover:[animation-play-state:paused]",
        )}
      >
        {items.map((item, idx) => (
          <li
            key={item.name + idx}
            className={
              item.image
                ? "relative w-[160px] shrink-0 overflow-hidden rounded-xl border border-[#25283a] bg-[#111321] sm:w-[180px]"
                : "relative w-[350px] max-w-full shrink-0 rounded-2xl border border-b-0 border-zinc-200 bg-[linear-gradient(180deg,#fafafa,#f5f5f5)] px-8 py-6 md:w-[450px] dark:border-zinc-700 dark:bg-[linear-gradient(180deg,#27272a,#18181b)]"
            }
          >
            {item.image ? (
              <Link href={item.href ?? "#"} className="block">
                <div className="relative aspect-[3/4] overflow-hidden bg-[#191d30]">
                  <img
                    src={item.image}
                    alt={item.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  {item.score != null && (
                    <span className="absolute left-2 top-2 rounded bg-black/75 px-2 py-0.5 text-xs font-bold text-amber-300">
                      ★ {item.score.toFixed(2)}
                    </span>
                  )}
                </div>
                <div className="p-2.5">
                  <p className="line-clamp-2 min-h-8 text-xs font-semibold text-white">
                    {item.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#94a3b8]">
                    {item.title}
                  </p>
                </div>
              </Link>
            ) : (
              <blockquote>
              <div
                aria-hidden="true"
                className="user-select-none pointer-events-none absolute -top-0.5 -left-0.5 -z-1 h-[calc(100%_+_4px)] w-[calc(100%_+_4px)]"
              ></div>
              <span className="relative z-20 text-sm leading-[1.6] font-normal text-neutral-800 dark:text-gray-100">
                {item.quote}
              </span>
              <div className="relative z-20 mt-6 flex flex-row items-center">
                <span className="flex flex-col gap-1">
                  <span className="text-sm leading-[1.6] font-normal text-neutral-500 dark:text-gray-400">
                    {item.name}
                  </span>
                  <span className="text-sm leading-[1.6] font-normal text-neutral-500 dark:text-gray-400">
                    {item.title}
                  </span>
                </span>
              </div>
            </blockquote>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};
