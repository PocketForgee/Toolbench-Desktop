import type { Stat, ToolDef } from "../../core/types";
import { easeLabel, readability } from "../_lib/textstats";

const def: ToolDef<string, Stat[]> = {
  id: "readability-score-flesch",
  name: "Readability Score (Flesch)",
  category: "Text & writing",
  template: "text",
  keywords: ["readability", "flesch", "flesch-kincaid", "grade level", "reading ease", "gunning fog", "smog"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Flesch reading ease (higher is easier; 60–70 is plain English) and the school grade from five formulas. Written for English text.",
  async run(text) {
    const r = readability(text);
    if (!r.words) return [];
    return [
      { label: "Flesch reading ease", value: String(r.ease) },
      { label: "Reads as", value: easeLabel(r.ease) },
      { label: "Flesch–Kincaid grade", value: String(r.grade) },
      { label: "Gunning fog", value: String(r.fog) },
      { label: "SMOG", value: String(r.smog) },
      { label: "Coleman–Liau", value: String(r.coleman) },
      { label: "Automated readability", value: String(r.ari) },
      { label: "Words of 3+ syllables", value: `${Math.round((100 * r.complex) / r.words)}%` },
    ];
  },
  examples: [
    {
      name: "simple sentence",
      input: "The cat sat on the mat.",
      // 6 words, 1 sentence, 6 syllables: 206.835 − 1.015·6 − 84.6·1 = 116.1; FK grade 0.39·6 + 11.8 − 15.59 = −1.4
      expect: (o) => o[0]!.value === "116.1" && o[2]!.value === "-1.4" && o[1]!.value === "Very easy (age 11)",
    },
    {
      name: "edge: dense academic prose scores hard",
      input:
        "Organizational communication methodologies necessitate comprehensive understanding of interdisciplinary epistemological considerations.",
      expect: (o) => Number(o[0]!.value) < 0 && Number(o[2]!.value) > 18,
    },
    { name: "edge: no words", input: "!!! ...", expect: [] },
  ],
};
export default def;
