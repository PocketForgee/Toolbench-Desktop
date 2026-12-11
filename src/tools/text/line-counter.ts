import { fmtInt } from "../../core/format";
import type { Stat, ToolDef } from "../../core/types";

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
const len = (s: string) => [...graphemes.segment(s)].length;

const def: ToolDef<string, Stat[]> = {
  id: "line-counter",
  name: "Line Counter",
  category: "Text & writing",
  template: "text",
  keywords: ["line count", "count lines", "lines of code", "loc", "blank lines", "longest line"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "Lines in a text or file: with text, blank, and the longest one (useful for code and CSV checks).",
  async run(text) {
    if (!text) return [{ label: "Lines", value: "0" }];
    // A final newline ends the last line; it doesn't start a new one (wc -l counts the same way, plus one if unterminated).
    const lines = text.replace(/\r?\n$/, "").split(/\r\n|\r|\n/);
    const lens = lines.map(len);
    const blank = lines.filter((l) => !l.trim()).length;
    const longest = Math.max(...lens);
    return [
      { label: "Lines", value: fmtInt(lines.length) },
      { label: "With text", value: fmtInt(lines.length - blank) },
      { label: "Blank", value: fmtInt(blank) },
      { label: "Longest line", value: `${fmtInt(longest)} chars (line ${fmtInt(lens.indexOf(longest) + 1)})` },
      { label: "Average length", value: `${(lens.reduce((a, b) => a + b, 0) / lines.length).toFixed(1)} chars` },
    ];
  },
  examples: [
    {
      name: "a file with a final newline",
      input: "one\n\nthree33\n",
      expect: (o) => o[0]!.value === "3" && o[2]!.value === "1" && o[3]!.value === "7 chars (line 3)",
    },
    { name: "edge: CRLF and lone CR", input: "a\r\nb\rc", expect: (o) => o[0]!.value === "3" },
    { name: "edge: empty", input: "", expect: [{ label: "Lines", value: "0" }] },
  ],
};
export default def;
