import type { ToolDef } from "../../core/types";
import { int } from "../_lib/random";
import { wordList } from "../_lib/textstats";

type Opt = { min: number; max: number };

/**
 * Phrases of min–max words that occur more than once, longest first. A shorter phrase is
 * dropped when every one of its uses sits inside a longer repeated phrase.
 */
export function repeatedPhrases(text: string, min = 3, max = 8) {
  const ws = wordList(text).map((w) => w.toLocaleLowerCase());
  const found: [phrase: string, n: number][] = [];
  for (let len = Math.min(max, ws.length); len >= min; len--) {
    const m = new Map<string, number>();
    for (let i = 0; i + len <= ws.length; i++) {
      const p = ws.slice(i, i + len).join(" ");
      m.set(p, (m.get(p) ?? 0) + 1);
    }
    for (const [p, n] of m) {
      if (n < 2) continue;
      const covered = found.some(([q, qn]) => qn === n && ` ${q} `.includes(` ${p} `));
      if (!covered) found.push([p, n]);
    }
  }
  return found.sort(
    (a, b) => b[1] - a[1] || b[0].split(" ").length - a[0].split(" ").length || a[0].localeCompare(b[0]),
  );
}

const def: ToolDef<string, string, Opt> = {
  id: "repeated-phrase-finder",
  name: "Repeated Phrase Finder",
  category: "Text & writing",
  template: "text",
  keywords: ["repeated phrases", "repetition", "overused phrases", "phrase frequency", "n-grams", "editing"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Phrases you have used more than once, most repeated first. Good for spotting tics in an essay or a script.",
  worker: true,
  options: {
    defaults: { min: 3, max: 8 },
    fields: [
      { key: "min", label: "Shortest phrase (words)", type: "slider", min: 2, max: 10, ends: ["2", "10"] },
      { key: "max", label: "Longest phrase (words)", type: "slider", min: 2, max: 20, ends: ["2", "20"] },
    ],
  },
  async run(text, o) {
    const min = int(o.min, 2, 10, 3);
    const max = Math.max(min, int(o.max, 2, 20, 8));
    const found = repeatedPhrases(text, min, max).slice(0, 200);
    if (!found.length) return text.trim() ? "No phrase is repeated." : "";
    return found.map(([p, n]) => `${n}×  ${p}`).join("\n");
  },
  examples: [
    {
      name: "a repeated phrase",
      input: "At the end of the day, we ship. At the end of the day, we rest. In the end we win.",
      expect: "2×  at the end of the day we",
    },
    {
      name: "edge: two-word phrases",
      input: "big data and big data again, small data",
      opts: { min: 2, max: 2 },
      expect: "2×  big data",
    },
    { name: "edge: nothing repeated", input: "Every word here is new.", expect: "No phrase is repeated." },
  ],
};
export default def;
