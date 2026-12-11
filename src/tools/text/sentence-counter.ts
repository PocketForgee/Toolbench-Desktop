import { fmtInt } from "../../core/format";
import type { Stat, ToolDef } from "../../core/types";
import { sentenceList, wordList } from "../_lib/textstats";

const def: ToolDef<string, Stat[]> = {
  id: "sentence-counter",
  name: "Sentence Counter",
  category: "Text & writing",
  template: "text",
  keywords: ["sentence count", "count sentences", "sentence length", "average sentence", "long sentences"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Sentences, their average length and the long ones (over 25 words) that are worth splitting. Mr. and 3.5 don't end a sentence.",
  async run(text) {
    const ss = sentenceList(text);
    const lens = ss.map((s) => wordList(s).length);
    const total = lens.reduce((a, b) => a + b, 0);
    const longest = lens.length ? Math.max(...lens) : 0;
    return [
      { label: "Sentences", value: fmtInt(ss.length) },
      { label: "Average words per sentence", value: ss.length ? (total / ss.length).toFixed(1) : "0" },
      { label: "Longest sentence", value: `${fmtInt(longest)} words` },
      { label: "Over 25 words", value: fmtInt(lens.filter((n) => n > 25).length) },
      { label: "Questions", value: fmtInt(ss.filter((s) => /\?["”’)]*$/.test(s)).length) },
    ];
  },
  examples: [
    {
      name: "three sentences",
      input: "Dr. Rao paid $3.50. Was it fair? Yes!",
      expect: (o) => o[0]!.value === "3" && o[4]!.value === "1",
    },
    { name: "edge: empty", input: "", expect: (o) => o[0]!.value === "0" && o[1]!.value === "0" },
    {
      name: "edge: a long sentence",
      input: `${"word ".repeat(30).trim()}. Short one.`,
      expect: (o) => o[3]!.value === "1" && o[2]!.value === "30 words" && o[1]!.value === "16.0",
    },
  ],
};
export default def;
