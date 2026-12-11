import type { ToolDef } from "../../core/types";
import { lineOp } from "../_lib/lines";

type Opt = { what: "lines" | "chars" | "words" };

const def: ToolDef<string, string, Opt> = {
  id: "reverse-lines",
  name: "Reverse Lines",
  category: "Text & writing",
  template: "text",
  keywords: ["reverse lines", "flip order", "upside down list", "reverse text", "backwards"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Puts the last line first. Can also reverse the words or letters in each line, keeping emoji whole.",
  options: {
    defaults: { what: "lines" },
    fields: [
      {
        key: "what",
        label: "Reverse",
        type: "segmented",
        choices: [
          ["lines", "Line order"],
          ["words", "Words in each line"],
          ["chars", "Letters in each line"],
        ],
      },
    ],
  },
  async run(text, o) {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return lineOp(text, (lines) =>
      o.what === "chars"
        ? lines.map((l) =>
            Array.from(seg.segment(l), (s) => s.segment)
              .reverse()
              .join(""),
          )
        : o.what === "words"
          ? lines.map((l) => l.split(/(\s+)/).reverse().join(""))
          : [...lines].reverse(),
    );
  },
  examples: [
    { name: "line order", input: "one\ntwo\nthree\n", expect: "three\ntwo\none\n" },
    { name: "edge: letters, emoji and accents kept whole", input: "ab👍🏽é", opts: { what: "chars" }, expect: "é👍🏽ba" },
    {
      name: "edge: words",
      input: "the quick fox\nhi there",
      opts: { what: "words" },
      expect: "fox quick the\nthere hi",
    },
  ],
};
export default def;
