import type { ToolDef } from "../../core/types";
import { syllables, wordList } from "../_lib/textstats";

const def: ToolDef<string, string> = {
  id: "syllable-counter",
  name: "Syllable Counter",
  category: "Text & writing",
  template: "text",
  keywords: ["syllable count", "syllables", "haiku", "poem meter", "count syllables", "5-7-5"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Syllables in each line, for haiku (5-7-5), lyrics and verse. English spelling rules; unusual words may be off by one.",
  async run(text) {
    if (!text.trim()) return "";
    let total = 0;
    const rows = text.split(/\r?\n/).map((line) => {
      const ws = wordList(line);
      const n = ws.reduce((s, w) => s + syllables(w), 0);
      total += n;
      return line.trim()
        ? `${String(n).padStart(3)}  ${line}  (${ws.map((w) => `${w} ${syllables(w)}`).join(", ")})`
        : "";
    });
    return `${rows.join("\n")}\n\nTotal: ${total} syllables`;
  },
  examples: [
    {
      name: "a haiku",
      input: "An old silent pond\nA frog jumps into the pond\nSplash! Silence again",
      expect: (s) =>
        /^ {2}5 {2}An old/.test(s) &&
        /\n {2}7 {2}A frog/.test(s) &&
        /\n {2}5 {2}Splash/.test(s) &&
        s.endsWith("Total: 17 syllables"),
    },
    {
      name: "edge: endings",
      input: "table jumped wanted boxes makes beautiful readability",
      expect: (s) => s.includes("table 2, jumped 1, wanted 2, boxes 2, makes 1, beautiful 3, readability 5"),
    },
    { name: "edge: empty", input: "  ", expect: "" },
  ],
};
export default def;
