// AI Assistant — Phase 7, rule-based, no API key.
// This is NOT a language model: it matches keywords and your library,
// then runs the same recommendation and search code the rest of the site
// uses. The page says so up front. A real LLM API key would unlock
// free-form conversation; until then this answers the questions it can
// actually answer, and says so when it can't.
"use client";

import { useRef, useState } from "react";
import AnimeCard from "@/components/AnimeCard";
import {
  getAiringSchedule,
  getAnimeById,
  getTopAnime,
  searchAnimePaged,
  searchAnimeSuggestions,
  type Anime,
} from "@/lib/api-client";
import { parseNaturalSearch, describeParsed } from "@/lib/nl-search";
import {
  librarySeedWeight,
  recommendFromLibrary,
  recommendWithReasons,
} from "@/lib/recommendations";
import { useLibrary } from "@/lib/library";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  anime?: Anime[];
  reasons?: string[];
}

const EXAMPLES = [
  "What should I watch?",
  "Sad romance anime with time travel",
  "Something like Frieren",
  "What's airing today?",
  "Best action movies",
];

export default function AssistantPage() {
  const { items: library } = useLibrary();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hi, I'm the ANIMYRA assistant. I run on your device with no AI API key — I match keywords and your library, I don't chat like a language model. Ask me for a recommendation, what's airing today, or describe what you want to watch.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const scrollDown = () => {
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  async function answer(raw: string): Promise<ChatMessage> {
    const text = raw.trim();
    const lower = text.toLowerCase();

    // What's airing today / tomorrow.
    if (lower.includes("airing")) {
      const r = await getAiringSchedule(2);
      if (!r.available || r.data.length === 0) {
        return { role: "assistant", text: "I couldn't load the airing schedule right now — Jikan and AniList are both unreachable from the server. Try again later." };
      }
      const today = new Date();
      const isToday = (sec: number) => {
        const d = new Date(sec * 1000);
        return d.toDateString() === today.toDateString();
      };
      const todays = r.data.filter((e) => isToday(e.airingAt));
      const list = todays.length ? todays : r.data.slice(0, 12);
      const lines = list
        .slice(0, 12)
        .map((e) => {
          const t = new Date(e.airingAt * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
          return `• ${e.title_english ?? e.title}${e.episode ? ` — episode ${e.episode}` : ""} at ${t}`;
        })
        .join("\n");
      return {
        role: "assistant",
        text: `${todays.length ? "Airing today:" : "Nothing left today — here are the next episodes coming up:"}\n${lines}`,
      };
    }

    // "What should I watch?" — personal picks from the library.
    if (lower.includes("what should i watch") || lower.includes("recommend something") || lower === "recommend") {
      const pool = (await getTopAnime(24)).data;
      if (!library.length) {
        const top = pool.slice(0, 6);
        return {
          role: "assistant",
          text: "Your library is empty, so here are the top-rated anime to start with. Add some to your library and I'll personalise this.",
          anime: top,
        };
      }
      const seeds = [];
      for (const item of library.slice(0, 5)) {
        const found = (await getAnimeById(String(item.mal_id))).data;
        if (found) seeds.push({ anime: found, weight: librarySeedWeight(item), libraryStatus: item.status });
      }
      if (!seeds.length) {
        return { role: "assistant", text: "I couldn't load your library titles right now — try again in a moment." };
      }
      const recs = recommendFromLibrary(seeds, pool, 12);
      return {
        role: "assistant",
        text: "Based on your library, weighted towards what you're watching and finished:",
        anime: recs.map((r) => r.anime),
        reasons: recs.map((r) => r.reasons[0]),
      };
    }

    // "Something like X" — similar to a named title.
    const likeMatch = /like\s+(.+)/i.exec(text);
    if (lower.includes("like ") && likeMatch) {
      const name = likeMatch[1].replace(/["']/g, "").trim();
      const sugg = await searchAnimeSuggestions(name);
      const seed = sugg[0] ? (await getAnimeById(String(sugg[0].mal_id))).data ?? sugg[0] : null;
      if (!seed) {
        return { role: "assistant", text: `I couldn't find an anime called “${name}”. Try the exact title, or describe it instead — e.g. “sad romance anime”.` };
      }
      const pool = (await getTopAnime(24)).data;
      const recs = recommendWithReasons(seed, pool, 12);
      if (!recs.length) {
        return { role: "assistant", text: `I found ${seed.title_english ?? seed.title}, but nothing similar in the top list right now.` };
      }
      return {
        role: "assistant",
        text: `Because you liked ${seed.title_english ?? seed.title}:`,
        anime: recs.map((r) => r.anime),
        reasons: recs.map((r) => r.reasons.join(" · ")),
      };
    }

    // Anything else: natural-language search.
    const parsed = parseNaturalSearch(text);
    if (!parsed.understood.length) {
      return {
        role: "assistant",
        text: "I didn't understand that one. I can do: “what should I watch?”, “something like Frieren”, “what's airing today?”, or a description like “sad romance anime with time travel”.",
      };
    }
    const r = await searchAnimePaged(parsed.filters, 1, 12);
    if (!r.data.length) {
      return {
        role: "assistant",
        text: `${describeParsed(parsed)}\n\nNo matches found — try dropping a word or two.`,
      };
    }
    return {
      role: "assistant",
      text: `${describeParsed(parsed)}\n\nHere are the closest matches${r.fromMock ? " (from the built-in samples — the live catalogues are unreachable right now)" : ""}:`,
      anime: r.data,
    };
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text }]);
    setBusy(true);
    scrollDown();
    try {
      const reply = await answer(text);
      setMessages((m) => [...m, reply]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", text: "Something went wrong answering that — the catalogues may be unreachable right now. Try again in a moment." }]);
    } finally {
      setBusy(false);
      scrollDown();
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <h1 className="mt-8 text-3xl font-extrabold text-white">AI Assistant</h1>
      <p className="mt-1 text-sm text-[#94a3b8]">
        Keyword-based assistant — no AI API key, no language model. It matches your words and
        your library against the anime catalogue. A real LLM key would unlock free-form chat;
        until then it answers what it can and says so when it can&apos;t.
      </p>

      <div className="mt-6 space-y-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                m.role === "user" ? "bg-[#8b5cf6] text-white" : "border border-[#25283a] bg-[#111321] text-zinc-200"
              }`}
            >
              {m.text}
              {m.anime && m.anime.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {m.anime.slice(0, 8).map((a) => (
                    <AnimeCard key={a.mal_id} anime={a} index={0} />
                  ))}
                </div>
              )}
              {m.reasons && m.reasons.length > 0 && m.anime && (
                <ul className="mt-3 space-y-1 text-xs text-[#94a3b8]">
                  {m.anime.slice(0, 8).map((a, j) => (
                    <li key={a.mal_id}>
                      <span className="font-semibold text-zinc-200">{a.title_english ?? a.title}</span>
                      {m.reasons?.[j] ? ` — ${m.reasons[j]}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ))}
        {busy && <p className="text-sm text-[#94a3b8]">Thinking…</p>}
        <div ref={bottomRef} />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => {
              setInput(ex);
            }}
            className="rounded-full border border-[#25283a] bg-[#111321] px-3 py-1.5 text-xs text-zinc-300 hover:border-[#8b5cf6]"
          >
            {ex}
          </button>
        ))}
      </div>

      <form onSubmit={send} className="mt-4 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask for a recommendation, or describe what you want…"
          aria-label="Ask the assistant"
          className="min-w-0 flex-1 rounded-lg border border-[#25283a] bg-[#111321] px-3 py-2.5 text-sm text-white placeholder-[#94a3b8] outline-none focus:border-[#8b5cf6]"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="shrink-0 rounded-lg bg-[#8b5cf6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#7c3aed] disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}
