"use client";

import { cn } from "@/lib/utils";
import Link from "next/link";
import React, { useEffect, useRef } from "react";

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
  // The list is rendered DOUBLED declaratively (not cloned with
  // cloneNode): React owns all the nodes, so a later re-render can
  // never strip the second copy out from under the auto-scroll loop.
  // Auto-scroll runs by moving scrollLeft, not a CSS animation — so a
  // manual swipe / drag actually moves the strip and it STAYS where the
  // viewer left it, then the auto-scroll resumes from there a few
  // seconds later. The duplicated list makes wrapping at the halfway
  // point seamless.
  const doubled = [...items, ...items];
  const pausedRef = useRef(false);
  const resumeAtRef = useRef(0);
  // Fractional scroll position, kept in a ref: assigning
  // `el.scrollLeft += 0.45` every frame does NOT accumulate — the
  // browser snaps each tiny write back to a whole pixel, so the strip
  // never moves. Accumulate the fraction here and write the total.
  const posRef = useRef(0);
  const mouseDragRef = useRef<{ startX: number; startScroll: number } | null>(null);
  const draggedRef = useRef(false);

  useEffect(() => {
    let raf = 0;
    const step = () => {
      const el = containerRef.current;
      if (el && !pausedRef.current && Date.now() >= resumeAtRef.current) {
        const pxPerFrame =
          speed === "fast" ? 1.1 : speed === "normal" ? 0.7 : 0.45;
        const half = el.scrollWidth / 2;
        if (half > 0) {
          // If the viewer moved the strip by hand (touch scroll /
          // mouse drag), adopt their position before continuing.
          if (Math.abs(el.scrollLeft - posRef.current) > 2) {
            posRef.current = el.scrollLeft;
          }
          posRef.current += direction === "left" ? pxPerFrame : -pxPerFrame;
          if (posRef.current >= half) posRef.current -= half;
          if (posRef.current < 0) posRef.current += half;
          el.scrollLeft = posRef.current;
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [direction, speed]);

  const pauseAuto = (resumeDelayMs: number) => {
    pausedRef.current = true;
    resumeAtRef.current = Date.now() + resumeDelayMs;
  };
  const resumeAutoSoon = () => {
    // Let go: stay paused a moment, then auto-scroll resumes from
    // wherever the viewer left the strip.
    pausedRef.current = false;
    resumeAtRef.current = Date.now() + 3000;
  };

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => {
        if (pauseOnHover) pausedRef.current = true;
      }}
      onMouseLeave={() => {
        if (pauseOnHover && !mouseDragRef.current) pausedRef.current = false;
      }}
      onPointerDown={(e) => {
        draggedRef.current = false;
        pauseAuto(10_000);
        if (e.pointerType === "mouse") {
          const el = containerRef.current;
          if (!el) return;
          posRef.current = el.scrollLeft;
          mouseDragRef.current = { startX: e.clientX, startScroll: el.scrollLeft };
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        // Touch uses the browser's native horizontal scroll (the strip
        // is overflow-x-auto), so no custom drag math is needed there.
      }}
      onPointerMove={(e) => {
        const drag = mouseDragRef.current;
        const el = containerRef.current;
        if (!drag || !el) return;
        const dx = e.clientX - drag.startX;
        if (Math.abs(dx) > 10) draggedRef.current = true;
        el.scrollLeft = drag.startScroll - dx;
      }}
      onPointerUp={() => {
        mouseDragRef.current = null;
        resumeAutoSoon();
      }}
      onPointerCancel={() => {
        mouseDragRef.current = null;
        resumeAutoSoon();
      }}
      onTouchStart={() => pauseAuto(10_000)}
      onTouchEnd={() => resumeAutoSoon()}
      onClickCapture={(e) => {
        // A drag / swipe ending on a poster must not also open it.
        if (draggedRef.current) {
          e.preventDefault();
          e.stopPropagation();
          draggedRef.current = false;
        }
      }}
      className={cn(
        "scroller relative z-20 max-w-7xl cursor-grab overflow-x-auto select-none [touch-action:pan-x_pan-y] [mask-image:linear-gradient(to_right,transparent,white_20%,white_80%,transparent)] [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]",
        className,
      )}
    >
      <ul className="flex w-max min-w-full shrink-0 flex-nowrap gap-4 py-4">
        {doubled.map((item, idx) => (
          <li
            key={item.name + idx}
            className={
              item.image
                ? "relative w-[160px] shrink-0 overflow-hidden rounded-xl border border-[#25283a] bg-[#111321] sm:w-[180px]"
                : "relative w-[350px] max-w-full shrink-0 rounded-2xl border border-b-0 border-zinc-200 bg-[linear-gradient(180deg,#fafafa,#f5f5f5)] px-8 py-6 md:w-[450px] dark:border-zinc-700 dark:bg-[linear-gradient(180deg,#27272a,#18181b)]"
            }
          >
            {item.image ? (
              <Link href={item.href ?? "#"} className="block" draggable={false}>
                <div className="relative aspect-[3/4] overflow-hidden bg-[#191d30]">
                  <img
                    src={item.image}
                    alt={item.name}
                    loading="lazy"
                    draggable={false}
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
