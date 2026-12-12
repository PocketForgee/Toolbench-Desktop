import type { ToolDef } from "../../core/types";
import { int } from "../_lib/random";
import { frequencies, STOP, wordList } from "../_lib/textstats";

type Opt = { mode: "phrases" | "words"; top: number };

/** RAKE (Rose et al., 2010): phrases split at stop words and punctuation, scored by word degree ÷ frequency. */
export function rake(text: string): [phrase: string, score: number, count: number][] {
  const phrases: string[][] = [];
  for (const chunk of text.toLocaleLowerCase().split(/[.,;:!?()[\]{}"“”‘’\n\r\t—–]+|\s[-']\s/)) {
    let cur: string[] = [];
    for (const w of wordList(chunk)) {
      if (STOP.has(w) || /^\d+$/.test(w)) {
        if (cur.length) phrases.push(cur);
        cur = [];
      } else cur.push(w);
    }
    if (cur.length) phrases.push(cur);
  }
  const freq = new Map<string, number>();
  const degree = new Map<string, number>();
  for (const p of phrases)
    for (const w of p) {
      freq.set(w, (freq.get(w) ?? 0) + 1);
      degree.set(w, (degree.get(w) ?? 0) + p.length);
    }
  const out = new Map<string, [number, number]>();
  for (const p of phrases) {
    const key = p.join(" ");
    const score = p.reduce((s, w) => s + degree.get(w)! / freq.get(w)!, 0);
    const prev = out.get(key);
    out.set(key, [score, (prev?.[1] ?? 0) + 1]);
  }
  return [...out]
    .map(([k, [s, c]]) => [k, s, c] as [string, number, number])
    .sort((a, b) => b[1] - a[1] || b[2] - a[2] || a[0].localeCompare(b[0]));
}

const def: ToolDef<string, string, Opt> = {
  id: "keyword-extractor",
  name: "Keyword Extractor",
  category: "Text & writing",
  template: "text",
  keywords: ["extract keywords", "key phrases", "rake", "topics from text", "tags generator", "seo keywords"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Pulls the key phrases out of any text using RAKE, which scores phrases by how their words cluster, or lists the most frequent single words. English stop words are skipped.",
  options: {
    defaults: { mode: "phrases", top: 10 },
    fields: [
      {
        key: "mode",
        label: "Find",
        type: "segmented",
        choices: [
          ["phrases", "Key phrases"],
          ["words", "Single words"],
        ],
      },
      { key: "top", label: "How many", type: "slider", min: 3, max: 50 },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const n = int(o.top, 3, 50, 10);
    if (o.mode === "words")
      return frequencies(wordList(text), true, 3)
        .slice(0, n)
        .map(([w, c]) => `${w} (${c}×)`)
        .join("\n");
    return rake(text)
      .slice(0, n)
      .map(([p, s, c]) => `${p} (score ${+s.toFixed(1)}${c > 1 ? `, ${c}×` : ""})`)
      .join("\n");
  },
  examples: [
    {
      name: "phrases from a product blurb",
      input:
        "Offline tool kit for your phone. The offline tool kit compresses photos and merges PDF files without uploads.",
      expect: (s) =>
        s.split("\n")[0] === "merges pdf files without uploads (score 25)" &&
        s.includes("\noffline tool kit (score 12)"),
    },
    {
      name: "edge: single words",
      input: "Rust is fast. Rust is safe. Rust compiles to native code. Code runs fast.",
      opts: { mode: "words", top: 3 },
      expect: "rust (3×)\ncode (2×)\nfast (2×)",
    },
    { name: "edge: only stop words", input: "and the of to", expect: "" },
    { name: "edge: empty", input: " ", expect: "" },
  ],
};
export default def;
