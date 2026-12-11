import type { ToolDef } from "../../core/types";
import { STOP, wordList } from "../_lib/textstats";

type Opt = { keywords: string; size: "1" | "2" | "3" };

/** Count of each run of n words; phrases starting or ending in a common word are skipped. */
function ngrams(ws: string[], n: number) {
  const m = new Map<string, number>();
  for (let i = 0; i + n <= ws.length; i++) {
    const g = ws.slice(i, i + n);
    if (STOP.has(g[0]!) || STOP.has(g[n - 1]!) || g.some((w) => /^\d+$/.test(w))) continue;
    const k = g.join(" ");
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

const def: ToolDef<string, string, Opt> = {
  id: "keyword-density-checker",
  name: "Keyword Density Checker",
  category: "Text & writing",
  template: "text",
  keywords: ["keyword density", "seo keywords", "keyword count", "phrase frequency", "keyword stuffing"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "How often your keywords appear, as a share of all words. Leave the box empty to see the top one-, two- or three-word phrases. Around 1–2% reads naturally.",
  options: {
    defaults: { keywords: "", size: "1" },
    fields: [
      { key: "keywords", label: "Keywords (comma between)", type: "text", placeholder: "coffee, cold brew" },
      {
        key: "size",
        label: "Phrases of",
        type: "segmented",
        choices: [
          ["1", "1 word"],
          ["2", "2 words"],
          ["3", "3 words"],
        ],
      },
    ],
  },
  async run(text, o) {
    const ws = wordList(text).map((w) => w.toLocaleLowerCase());
    if (!ws.length) return "";
    const total = ws.length;
    const row = (k: string, n: number, w: number) =>
      `${k.padEnd(w)}  ${String(n).padStart(4)}  ${((100 * n * k.split(" ").length) / total).toFixed(2)}%`;
    const asked = (typeof o.keywords === "string" ? o.keywords : "")
      .split(",")
      .map((k) => wordList(k.toLocaleLowerCase()).join(" "))
      .filter(Boolean);
    let rows: [string, number][];
    if (asked.length) {
      rows = asked.map((k) => {
        const n = k.split(" ").length;
        return [k, ngrams(ws, n).get(k) ?? ws.reduce((c, _, i) => c + (ws.slice(i, i + n).join(" ") === k ? 1 : 0), 0)];
      });
    } else {
      const n = o.size === "2" ? 2 : o.size === "3" ? 3 : 1;
      rows = [...ngrams(ws, n)]
        .filter(([, c]) => n === 1 || c > 1)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 25);
    }
    if (!rows.length) return "No phrase appears twice.";
    const w = Math.max(...rows.map(([k]) => k.length));
    return `${total} words\n\n${rows.map(([k, n]) => row(k, n, w)).join("\n")}`;
  },
  examples: [
    {
      name: "your keywords",
      input: "Cold brew coffee is smooth. Coffee lovers make cold brew at home with coffee beans.",
      opts: { keywords: "coffee, cold brew" },
      expect: "15 words\n\ncoffee        3  20.00%\ncold brew     2  26.67%",
    },
    {
      name: "edge: top two-word phrases",
      input: "Green tea is good. Green tea helps. Black tea too.",
      opts: { size: "2" },
      expect: "10 words\n\ngreen tea     2  40.00%",
    },
    { name: "edge: nothing repeated", input: "one two three", opts: { size: "3" }, expect: "No phrase appears twice." },
  ],
};
export default def;
