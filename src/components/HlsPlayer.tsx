"use client";

import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";

export default function HlsPlayer({ src, title }: { src: string; title: string }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [levels, setLevels] = useState<{ index: number; height: number; bitrate: number }[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1); // -1 = Auto
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setError(null);
    setLevels([]);
    setCurrentLevel(-1);

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      // Safari / iOS: native HLS, no quality selector.
      video.src = src;
      return;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({ maxBufferLength: 30 });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setLevels(
          hls.levels.map((l, i) => ({ index: i, height: l.height, bitrate: l.bitrate }))
        );
        video.play().catch(() => {
          /* autoplay blocked — user presses play */
        });
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => setCurrentLevel(data.level));
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else {
            setError("This stream could not be played. Try another demo stream below.");
            hls.destroy();
          }
        }
      });
      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    setError("HLS is not supported in this browser. Try Safari, Chrome, or Firefox.");
  }, [src]);

  const chooseLevel = (index: number) => {
    setCurrentLevel(index);
    if (hlsRef.current) hlsRef.current.currentLevel = index; // -1 = Auto
  };

  return (
    <div>
      <div className="overflow-hidden rounded-xl border border-[#25283a] bg-black">
        <video ref={videoRef} controls playsInline preload="metadata" className="aspect-video w-full" aria-label={title} />
      </div>
      {error && (
        <p className="mt-3 rounded-lg border border-red-900 bg-red-950 px-3 py-2 text-sm text-red-200">{error}</p>
      )}
      {levels.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-[#94a3b8]">Quality:</span>
          <button
            onClick={() => chooseLevel(-1)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${currentLevel === -1 ? "bg-[#8b5cf6] text-white" : "bg-[#191d30] text-zinc-300 hover:bg-[#191d30]"}`}
          >
            Auto
          </button>
          {levels.map((l) => (
            <button
              key={l.index}
              onClick={() => chooseLevel(l.index)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${currentLevel === l.index ? "bg-[#8b5cf6] text-white" : "bg-[#191d30] text-zinc-300 hover:bg-[#191d30]"}`}
            >
              {l.height}p
            </button>
          ))}
          <span className="text-xs text-[#94a3b8]">({levels.length} renditions detected by hls.js)</span>
        </div>
      )}
      {levels.length === 0 && !error && (
        <p className="mt-3 text-xs text-[#94a3b8]">Native HLS playback (Safari) — quality is handled by the browser.</p>
      )}
    </div>
  );
}
