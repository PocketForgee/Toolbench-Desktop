import { fmtInt } from "../../core/format";
import type { Stat, ToolDef } from "../../core/types";

// Reading 238 wpm: Brysbaert (2019), "How many words do we read per minute?", silent reading of English non-fiction.
// Speaking 130 wpm: a typical presentation pace (NCVS guidance, 125–150 wpm).
const READ_WPM = 238;
const SPEAK_WPM = 130;

const words = new Intl.Segmenter("en", { granularity: "word" });
const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

const minutes = (n: number, wpm: number) => {
  if (!n) return "0 min";
  const s = Math.round((n / wpm) * 60);
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
};

export function count(text: string) {
  let w = 0;
  for (const seg of words.segment(text)) if (seg.isWordLike) w++;
  let chars = 0,
    noSpace = 0;
  for (const { segment } of graphemes.segment(text)) {
    chars++;
    if (!/^\s+$/u.test(segment)) noSpace++;
  }
  let sent = 0;
  for (const { segment } of sentences.segment(text)) if (/[\p{L}\p{N}]/u.test(segment)) sent++;
  const paras = text.split(/\n\s*\n/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length;
  return { words: w, chars, noSpace, sentences: sent, paragraphs: paras };
}

const def: ToolDef<string, Stat[]> = {
  id: "word-counter",
  name: "Word Counter",
  category: "Text & writing",
  template: "text",
  keywords: ["count", "words", "characters", "letters", "reading time", "essay", "length"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "Words, characters, sentences and reading time.",
  async run(text) {
    const c = count(text);
    return [
      { label: "Words", value: fmtInt(c.words) },
      { label: "Characters", value: fmtInt(c.chars) },
      { label: "Without spaces", value: fmtInt(c.noSpace) },
      { label: "Sentences", value: fmtInt(c.sentences) },
      { label: "Paragraphs", value: fmtInt(c.paragraphs) },
      { label: "Reading time", value: minutes(c.words, READ_WPM) },
      { label: "Speaking time", value: minutes(c.words, SPEAK_WPM) },
    ];
  },
  examples: [
    {
      name: "a sentence",
      input: "The quick brown fox jumps over the lazy dog.",
      expect: (o) => o[0]!.value === "9" && o[1]!.value === "44" && o[3]!.value === "1",
    },
    { name: "empty", input: "", expect: (o) => o.every((s) => s.value === "0" || s.value === "0 min") },
    {
      name: "unicode: emoji and accents count as one character each",
      input: "Café 👩‍👩‍👧 naïve",
      expect: (o) => o[0]!.value === "2" && o[1]!.value === "12",
    },
    {
      name: "paragraphs and sentences",
      input: "One. Two!\n\nThree?",
      expect: (o) => o[3]!.value === "3" && o[4]!.value === "2",
    },
  ],
};
export default def;
