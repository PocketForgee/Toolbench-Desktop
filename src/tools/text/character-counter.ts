import { fmtInt } from "../../core/format";
import type { Stat, ToolDef } from "../../core/types";
import { utf8 } from "../_lib/codec";
import { int } from "../_lib/random";

type Opt = { limit: number };

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });

const def: ToolDef<string, Stat[], Opt> = {
  id: "character-counter",
  name: "Character Counter",
  category: "Text & writing",
  template: "text",
  keywords: ["character count", "letter count", "char limit", "count characters", "bytes", "tweet length"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Characters as people see them (an emoji is one), with and without spaces, plus bytes and a limit to count down from.",
  options: {
    defaults: { limit: 0 },
    fields: [{ key: "limit", label: "Limit (0 for none)", type: "number", min: 0, max: 1000000, unit: "chars" }],
  },
  async run(text, o) {
    let chars = 0,
      spaces = 0,
      letters = 0,
      digits = 0,
      punct = 0,
      emoji = 0;
    for (const { segment: g } of graphemes.segment(text)) {
      chars++;
      if (/^\s+$/u.test(g)) spaces++;
      else if (/^\p{L}/u.test(g)) letters++;
      else if (/^\p{N}/u.test(g)) digits++;
      else if (/\p{Extended_Pictographic}/u.test(g)) emoji++;
      else if (/^\p{P}/u.test(g)) punct++;
    }
    const limit = int(o.limit, 0, 1_000_000, 0);
    const rows: Stat[] = [
      { label: "Characters", value: fmtInt(chars) },
      { label: "Without spaces", value: fmtInt(chars - spaces) },
      { label: "Letters", value: fmtInt(letters) },
      { label: "Digits", value: fmtInt(digits) },
      { label: "Spaces and line breaks", value: fmtInt(spaces) },
      { label: "Punctuation", value: fmtInt(punct) },
      { label: "Emoji", value: fmtInt(emoji) },
      { label: "UTF-8 bytes", value: fmtInt(utf8(text).length) },
    ];
    if (limit)
      rows.unshift({ label: chars > limit ? "Over the limit by" : "Left", value: fmtInt(Math.abs(limit - chars)) });
    return rows;
  },
  examples: [
    {
      name: "a sentence",
      input: "Hello, world! 123",
      expect: (o) =>
        o[0]!.value === "17" &&
        o[1]!.value === "15" &&
        o[2]!.value === "10" &&
        o[3]!.value === "3" &&
        o[5]!.value === "2",
    },
    {
      name: "edge: family emoji is one character, 18 bytes",
      input: "👩‍👩‍👧",
      expect: (o) => o[0]!.value === "1" && o[6]!.value === "1" && o[7]!.value === "18",
    },
    {
      name: "edge: over a limit",
      input: "abcdef",
      opts: { limit: 4 },
      expect: (o) => o[0]!.label === "Over the limit by" && o[0]!.value === "2",
    },
  ],
};
export default def;
