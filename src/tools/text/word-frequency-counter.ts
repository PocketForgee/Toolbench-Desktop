import type { ToolDef } from "../../core/types";
import { int } from "../_lib/random";
import { frequencies, wordList } from "../_lib/textstats";

type Opt = { skipStop: boolean; minLen: number; top: number; csv: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "word-frequency-counter",
  name: "Word Frequency Counter",
  category: "Text & writing",
  template: "text",
  keywords: ["word frequency", "most used words", "word count list", "frequent words", "concordance", "overused words"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Each word with how often it appears, most used first. Common words like the and of can be left out.",
  options: {
    defaults: { skipStop: true, minLen: 1, top: 50, csv: false },
    fields: [
      { key: "skipStop", label: "Leave out common words (the, of, and…)", type: "toggle" },
      { key: "minLen", label: "Shortest word", type: "slider", min: 1, max: 10, ends: ["1", "10"] },
      { key: "top", label: "Show the top", type: "number", min: 1, max: 10000 },
      { key: "csv", label: "As CSV", type: "toggle" },
    ],
  },
  async run(text, o) {
    const ws = wordList(text);
    const f = frequencies(ws, o.skipStop !== false, int(o.minLen, 1, 10, 1)).slice(0, int(o.top, 1, 10_000, 50));
    if (!f.length) return "";
    const total = ws.length;
    const pct = (n: number) => ((100 * n) / total).toFixed(2) + "%";
    if (o.csv === true)
      return [
        "word,count,percent",
        ...f.map(([w, n]) => `${/[",]/.test(w) ? `"${w.replace(/"/g, '""')}"` : w},${n},${pct(n)}`),
      ].join("\n");
    const width = Math.max(...f.map(([w]) => [...w].length));
    return f
      .map(([w, n]) => `${w.padEnd(width + (w.length - [...w].length))}  ${String(n).padStart(5)}  ${pct(n)}`)
      .join("\n");
  },
  examples: [
    {
      name: "common words left out",
      input: "The cat and the dog. The cat ran. A dog? A cat!",
      expect: "cat      3  25.00%\ndog      2  16.67%\nran      1  8.33%",
    },
    {
      name: "edge: CSV with all words, top 2",
      input: "b a b a c b",
      opts: { skipStop: false, top: 2, csv: true },
      expect: "word,count,percent\nb,3,50.00%\na,2,33.33%",
    },
    { name: "edge: no words", input: "123 456 !!", expect: "" },
  ],
};
export default def;
