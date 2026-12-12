import type { ToolDef } from "../../core/types";
import { int } from "../_lib/random";
import { sentenceList, STOP, wordList } from "../_lib/textstats";

type Opt = { sentences: number };

/** Picks the sentences that carry the most frequent content words, kept in their original order. */
export function summarize(text: string, n: number): string[] {
  const ss = sentenceList(text);
  if (ss.length <= n) return ss;
  const freq = new Map<string, number>();
  const words = ss.map((s) =>
    wordList(s)
      .map((w) => w.toLocaleLowerCase())
      .filter((w) => !STOP.has(w) && !/^\d+$/.test(w)),
  );
  for (const ws of words) for (const w of ws) freq.set(w, (freq.get(w) ?? 0) + 1);
  const top = Math.max(1, ...freq.values());
  const score = words.map((ws, i) => {
    const s = ws.reduce((t, w) => t + freq.get(w)! / top, 0) / Math.max(5, ws.length);
    return i === 0 ? s * 1.15 : s; // the opening sentence usually states the topic
  });
  const keep = new Set(
    score
      .map((s, i) => [s, i] as const)
      .sort((a, b) => b[0] - a[0] || a[1] - b[1])
      .slice(0, n)
      .map(([, i]) => i),
  );
  return ss.filter((_, i) => keep.has(i));
}

const def: ToolDef<string, string, Opt> = {
  id: "extractive-summarizer",
  name: "Extractive Summarizer",
  category: "Text & writing",
  template: "text",
  keywords: ["summarize text", "summary generator", "tldr", "key sentences", "shorten article", "summarizer"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Shortens an article to its most important sentences, picked by how often their key words appear. It quotes the text and never rewrites it, so nothing is made up.",
  options: {
    defaults: { sentences: 3 },
    fields: [{ key: "sentences", label: "Sentences to keep", type: "slider", min: 1, max: 10 }],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    return summarize(text, int(o.sentences, 1, 10, 3)).join(" ");
  },
  examples: [
    {
      name: "keeps the solar sentences",
      input:
        "Solar panels turn sunlight into electricity. My neighbour owns a red car. Solar electricity costs less every year as panels get cheaper. The weather was nice on Tuesday. Panels on a roof can power a home with solar electricity.",
      opts: { sentences: 2 },
      expect: (s) => s.split(". ").length === 2 && /solar/i.test(s) && !s.includes("red car") && !s.includes("weather"),
    },
    { name: "edge: shorter than asked", input: "One line only.", expect: "One line only." },
    {
      name: "edge: original order kept",
      input: "Cats sleep a lot. Dogs bark. Cats and kittens sleep in the sun. Birds sing. Cats purr when they sleep.",
      opts: { sentences: 2 },
      expect: (s) =>
        s.split(". ").length === 2 && !/Dogs|Birds/.test(s) && /^Cats sleep a lot\. Cats (and kittens|purr)/.test(s),
    },
    { name: "edge: empty", input: "", expect: "" },
  ],
};
export default def;
