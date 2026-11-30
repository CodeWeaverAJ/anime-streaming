"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Hls from "hls.js";

// HlsPlayer — Phase 5 player: quality selector (hls.js levels), playback
// speed, picture-in-picture, keyboard shortcuts, resume position, skip
// intro/outro (demo markers — the test streams have no real chapter data,
// so the buttons jump to fixed demo points), and an "Up next" autoplay
// overlay driven by the watch page (nextEpisodeLabel / onPlayNext).
// Resume position is per resumeKey (anime + episode + stream) in
// localStorage, so it never leaks across videos.

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const INTRO_END_SECONDS = 85; // demo marker: typical anime opening length
const OUTRO_START_SECONDS = 30; // demo marker: jump to 30s before the end
const RESUME_KEY_PREFIX = "animyra-resume-";

function formatTime(s: number): string {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}

export default function HlsPlayer({
  src,
  title,
  resumeKey,
  nextEpisodeLabel,
  onPlayNext,
  containerClassName,
}: {
  src: string;
  title: string;
  resumeKey: string;
  nextEpisodeLabel?: string | null;
  onPlayNext?: () => void;
  /** Override the video frame styling — the watch page uses it to make
      the player edge-to-edge on phones (like a mobile video app) instead
      of a floating desktop-style box. Defaults to the boxed frame. */
  containerClassName?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const lastSavedRef = useRef(0);
  const [levels, setLevels] = useState<{ index: number; height: number; bitrate: number }[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1); // -1 = Auto
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const [ended, setEnded] = useState(false);
  const [countdown, setCountdown] = useState(5);

  const storageKey = `${RESUME_KEY_PREFIX}${resumeKey}`;

  const clearResume = useCallback(() => {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Private mode — resume just won't persist.
    }
  }, [storageKey]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setError(null);
    setLevels([]);
    setCurrentLevel(-1);
    setCurrentTime(0);
    setDuration(0);
    setResumeAt(null);
    setEnded(false);
    lastSavedRef.current = 0;

    // Offer to resume where the viewer left off (only a real position:
    // past 10s and at least 30s before the end).
    try {
      const saved = Number(localStorage.getItem(storageKey) ?? "0");
      if (saved > 10) setResumeAt(saved);
    } catch {
      // Ignore storage errors.
    }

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
  }, [src, storageKey]);

  // Keep the chosen speed applied (it resets when the source changes).
  useEffect(() => {
    const video = videoRef.current;
    if (video) video.playbackRate = speed;
  }, [speed, src]);

  // "Up next" countdown: 5s after the video ends, auto-advance.
  useEffect(() => {
    if (!ended || !nextEpisodeLabel || !onPlayNext) return;
    setCountdown(5);
    const t = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(t);
          onPlayNext();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [ended, nextEpisodeLabel, onPlayNext]);

  // Keyboard shortcuts: Space play/pause, ←/→ seek 10s, ↑/↓ volume,
  // F fullscreen, M mute, P picture-in-picture. Ignored while typing or
  // when a button has focus (so Space still clicks the button).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const video = videoRef.current;
      if (!video) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space" && target?.tagName === "BUTTON") return;
      switch (e.code) {
        case "Space":
          e.preventDefault();
          if (video.paused) void video.play();
          else video.pause();
          break;
        case "ArrowLeft":
          e.preventDefault();
          video.currentTime = Math.max(0, video.currentTime - 10);
          break;
        case "ArrowRight":
          e.preventDefault();
          video.currentTime = Math.min(video.duration || 0, video.currentTime + 10);
          break;
        case "ArrowUp":
          e.preventDefault();
          video.volume = Math.min(1, video.volume + 0.1);
          break;
        case "ArrowDown":
          e.preventDefault();
          video.volume = Math.max(0, video.volume - 0.1);
          break;
        case "KeyF":
          if (document.fullscreenElement) void document.exitFullscreen();
          else void video.requestFullscreen();
          break;
        case "KeyM":
          video.muted = !video.muted;
          break;
        case "KeyP":
          if (document.pictureInPictureElement) void document.exitPictureInPicture();
          else void video.requestPictureInPicture().catch(() => {});
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    setCurrentTime(video.currentTime);
    setDuration(video.duration || 0);
    // Save resume position every 5s (and never near the very start/end).
    const now = Date.now();
    if (
      now - lastSavedRef.current > 5000 &&
      video.currentTime > 10 &&
      (!video.duration || video.currentTime < video.duration - 30)
    ) {
      lastSavedRef.current = now;
      try {
        localStorage.setItem(storageKey, String(Math.floor(video.currentTime)));
      } catch {
        // Ignore storage errors.
      }
    }
  };

  const onEnded = () => {
    clearResume();
    setEnded(true);
  };

  const chooseLevel = (index: number) => {
    setCurrentLevel(index);
    if (hlsRef.current) hlsRef.current.currentLevel = index; // -1 = Auto
  };

  const resume = () => {
    const video = videoRef.current;
    if (!video || resumeAt == null) return;
    video.currentTime = Math.min(resumeAt, (video.duration || resumeAt + 1) - 1);
    setResumeAt(null);
    void video.play().catch(() => {});
  };

  const skipIntro = () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.min(INTRO_END_SECONDS, (video.duration || INTRO_END_SECONDS + 1) - 1);
    void video.play().catch(() => {});
  };

  const skipOutro = () => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    video.currentTime = Math.max(0, video.duration - OUTRO_START_SECONDS);
    void video.play().catch(() => {});
  };

  const togglePiP = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      // PiP not available for this video — ignore.
    }
  };

  const showSkipIntro = duration > 120 && currentTime < INTRO_END_SECONDS;
  const showSkipOutro = duration > 120 && duration - currentTime > OUTRO_START_SECONDS + 5;

  return (
    <div>
      <div className={containerClassName ?? "relative overflow-hidden rounded-xl border border-[#25283a] bg-black"}>
        <video
          ref={videoRef}
          controls
          playsInline
          preload="metadata"
          className="aspect-video w-full"
          aria-label={title}
          onTimeUpdate={onTimeUpdate}
          onLoadedMetadata={onTimeUpdate}
          onEnded={onEnded}
          onPlay={() => setEnded(false)}
        />
        {ended && nextEpisodeLabel && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-4 text-center">
            <p className="text-lg font-bold text-white">Up next: {nextEpisodeLabel}</p>
            <p className="text-sm text-[#94a3b8]">Playing in {countdown}s…</p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onPlayNext}
                className="rounded-lg bg-[#8b5cf6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7c3aed]"
              >
                Play now
              </button>
              <button
                type="button"
                onClick={() => setEnded(false)}
                className="rounded-lg bg-[#191d30] px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {resumeAt != null && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-violet-500/50 bg-[#8b5cf6]/10 px-3 py-2">
          <span className="text-sm text-zinc-200">Resume from {formatTime(resumeAt)}?</span>
          <button
            type="button"
            onClick={resume}
            className="rounded-lg bg-[#8b5cf6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7c3aed]"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={() => {
              setResumeAt(null);
              clearResume();
            }}
            className="rounded-lg bg-[#191d30] px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700"
          >
            Start over
          </button>
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-lg border border-red-900 bg-red-950 px-3 py-2 text-sm text-red-200">{error}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {levels.length > 0 && (
          <>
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
          </>
        )}
        <span className="ml-2 text-sm text-[#94a3b8]">Speed:</span>
        {SPEEDS.map((s) => (
          <button
            key={s}
            onClick={() => setSpeed(s)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${speed === s ? "bg-[#8b5cf6] text-white" : "bg-[#191d30] text-zinc-300 hover:bg-zinc-700"}`}
          >
            {s}×
          </button>
        ))}
        <button
          type="button"
          onClick={() => void togglePiP()}
          className="ml-2 rounded-full bg-[#191d30] px-3 py-1 text-xs font-semibold text-zinc-300 hover:bg-zinc-700"
        >
          Picture-in-picture
        </button>
        {showSkipIntro && (
          <button
            type="button"
            onClick={skipIntro}
            title="Demo marker — jumps to 1:25, where an opening would normally end"
            className="rounded-full bg-[#191d30] px-3 py-1 text-xs font-semibold text-zinc-300 hover:bg-zinc-700"
          >
            Skip intro →
          </button>
        )}
        {showSkipOutro && (
          <button
            type="button"
            onClick={skipOutro}
            title="Demo marker — jumps to 30 seconds before the end"
            className="rounded-full bg-[#191d30] px-3 py-1 text-xs font-semibold text-zinc-300 hover:bg-zinc-700"
          >
            Skip outro →
          </button>
        )}
      </div>
      {levels.length === 0 && !error && (
        <p className="mt-3 text-xs text-[#94a3b8]">Native HLS playback (Safari) — quality is handled by the browser.</p>
      )}
      <p className="mt-2 text-xs text-[#94a3b8]">
        Shortcuts: Space play/pause · ←/→ seek 10s · ↑/↓ volume · F fullscreen · M mute · P picture-in-picture.
        Skip intro/outro use demo markers — the test streams carry no real chapter data.
      </p>
    </div>
  );
}
