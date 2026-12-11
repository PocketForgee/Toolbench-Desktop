import { fmtInt } from "../../core/format";
import type { Stat, ToolDef } from "../../core/types";
import { easeLabel, frequencies, readability, wordList } from "../_lib/textstats";
import { count, minutes } from "./word-counter";

const def: ToolDef<string, Stat[]> = {
  id: "text-analyzer",
  name: "Text Analyzer",
  category: "Text & writing",
  template: "text",
  keywords: ["text analysis", "text statistics", "vocabulary", "lexical density", "writing stats", "analyze text"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "Everything about a text at once: counts, vocabulary, word length, readability and its most used words.",
  async run(text) {
    const c = count(text);
    const ws = wordList(text);
    if (!ws.length) return [{ label: "Words", value: "0" }];
    const lower = ws.map((w) => w.toLocaleLowerCase());
    const unique = new Set(lower).size;
    const longest = ws.reduce((a, b) => ([...b].length > [...a].length ? b : a));
    const avg = ws.reduce((s, w) => s + [...w].length, 0) / ws.length;
    const r = readability(text);
    const top = frequencies(ws, true, 3).slice(0, 5);
    return [
      { label: "Words", value: fmtInt(c.words) },
      { label: "Unique words", value: `${fmtInt(unique)} (${Math.round((100 * unique) / ws.length)}%)` },
      { label: "Characters", value: fmtInt(c.chars) },
      { label: "Sentences", value: fmtInt(c.sentences) },
      { label: "Paragraphs", value: fmtInt(c.paragraphs) },
      { label: "Average word", value: `${avg.toFixed(1)} letters` },
      { label: "Longest word", value: longest },
      { label: "Reading time", value: minutes(c.words, 238) },
      { label: "Reading ease", value: `${r.ease} · ${easeLabel(r.ease)}` },
      { label: "Grade level", value: String(r.grade) },
      { label: "Most used", value: top.length ? top.map(([w, n]) => `${w} (${n})`).join(", ") : "—" },
    ];
  },
  examples: [
    {
      name: "a paragraph",
      input: "Rain fell on the quiet town. The town slept. Rain kept falling all night.",
      expect: (o) =>
        o[0]!.value === "14" &&
        o[1]!.value === "11 (79%)" &&
        o[3]!.value === "3" &&
        o[6]!.value === "falling" &&
        o[10]!.value === "rain (2), town (2), falling (1), fell (1), kept (1)",
    },
    { name: "edge: empty", input: "", expect: [{ label: "Words", value: "0" }] },
    { name: "edge: one word", input: "Hello", expect: (o) => o[1]!.value === "1 (100%)" && o[6]!.value === "Hello" },
  ],
};
export default def;
