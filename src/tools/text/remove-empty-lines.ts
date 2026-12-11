import type { ToolDef } from "../../core/types";
import { lineOp } from "../_lib/lines";

type Opt = { mode: "all" | "collapse"; spaces: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "remove-empty-lines",
  name: "Remove Empty Lines",
  category: "Text & writing",
  template: "text",
  keywords: ["remove empty lines", "blank lines", "delete blank lines", "compact text", "line breaks"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Removes blank lines, or squeezes runs of them into one so paragraphs stay apart.",
  options: {
    defaults: { mode: "all", spaces: true },
    fields: [
      {
        key: "mode",
        label: "Blank lines",
        type: "segmented",
        choices: [
          ["all", "Remove all"],
          ["collapse", "Keep one between paragraphs"],
        ],
      },
      { key: "spaces", label: "Lines of only spaces count as blank", type: "toggle" },
    ],
  },
  async run(text, o) {
    const blank = (l: string) => (o.spaces === false ? l === "" : !l.trim());
    return lineOp(text, (lines) =>
      o.mode === "collapse"
        ? lines
            .filter((l, i) => !blank(l) || (i > 0 && !blank(lines[i - 1]!)))
            .filter((l, i, a) => !(blank(l) && (i === 0 || i === a.length - 1)))
        : lines.filter((l) => !blank(l)),
    );
  },
  examples: [
    { name: "all blank lines", input: "a\n\n\nb\n  \nc\n", expect: "a\nb\nc\n" },
    {
      name: "edge: keep one between paragraphs",
      input: "\npara one\n\n\n\npara two\n\n",
      opts: { mode: "collapse" },
      expect: "para one\n\npara two\n",
    },
    { name: "edge: space-only lines kept when asked", input: "a\n \n\nb", opts: { spaces: false }, expect: "a\n \nb" },
  ],
};
export default def;
