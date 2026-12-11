import { fmtInt } from "../../core/format";
import type { Stat, ToolDef } from "../../core/types";
import { sentenceList, wordList } from "../_lib/textstats";

type Opt = { single: boolean };

const def: ToolDef<string, Stat[], Opt> = {
  id: "paragraph-counter",
  name: "Paragraph Counter",
  category: "Text & writing",
  template: "text",
  keywords: ["paragraph count", "count paragraphs", "paragraph length", "essay structure"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "Paragraphs and how long they run. Paragraphs are split by blank lines, or by every line break if you prefer.",
  options: {
    defaults: { single: false },
    fields: [{ key: "single", label: "Every line break starts a paragraph", type: "toggle" }],
  },
  async run(text, o) {
    const ps = text.split(o.single === true ? /\r?\n/ : /\r?\n\s*\r?\n/).filter((p) => /[\p{L}\p{N}]/u.test(p));
    const words = ps.map((p) => wordList(p).length);
    const sents = ps.map((p) => sentenceList(p).length);
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    return [
      { label: "Paragraphs", value: fmtInt(ps.length) },
      { label: "Average words", value: ps.length ? (sum(words) / ps.length).toFixed(1) : "0" },
      { label: "Average sentences", value: ps.length ? (sum(sents) / ps.length).toFixed(1) : "0" },
      { label: "Longest paragraph", value: `${fmtInt(words.length ? Math.max(...words) : 0)} words` },
    ];
  },
  examples: [
    {
      name: "two paragraphs",
      input: "One two. Three.\n\n\nFour five six.",
      expect: (o) => o[0]!.value === "2" && o[1]!.value === "3.0" && o[2]!.value === "1.5",
    },
    {
      name: "edge: line breaks as paragraphs",
      input: "a\nb\n\nc",
      opts: { single: true },
      expect: (o) => o[0]!.value === "3",
    },
    {
      name: "edge: blank-only text",
      input: " \n\n \t",
      expect: (o) => o[0]!.value === "0" && o[3]!.value === "0 words",
    },
  ],
};
export default def;
