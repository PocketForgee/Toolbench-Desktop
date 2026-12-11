import type { ToolDef } from "../../core/types";
import { lineOp } from "../_lib/lines";

type Opt = { ends: "both" | "start" | "end"; whole: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "trim-whitespace",
  name: "Trim Whitespace",
  category: "Text & writing",
  template: "text",
  keywords: ["trim", "whitespace", "leading spaces", "trailing spaces", "strip spaces", "indent"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Removes spaces and tabs at the start and end of every line, including non-breaking spaces.",
  options: {
    defaults: { ends: "both", whole: true },
    fields: [
      {
        key: "ends",
        label: "Trim",
        type: "segmented",
        choices: [
          ["both", "Both ends"],
          ["start", "Start"],
          ["end", "End"],
        ],
      },
      { key: "whole", label: "Also trim blank lines at the top and bottom", type: "toggle" },
    ],
  },
  async run(text, o) {
    // \s covers tabs, non-breaking and other Unicode spaces; the zero-width ones are added.
    const ws = "[\\s\\u200B\\uFEFF]+";
    const start = new RegExp(`^${ws}`),
      end = new RegExp(`${ws}$`);
    const out = lineOp(text, (lines) =>
      lines
        .map((l) => (o.ends === "end" ? l : l.replace(start, "")))
        .map((l) => (o.ends === "start" ? l : l.replace(end, ""))),
    );
    return o.whole === false ? out : out.replace(/^(?:[ \t]*\r?\n)+/, "").replace(/(?:\r?\n[ \t]*)+$/, "");
  },
  examples: [
    { name: "both ends", input: "  hello  \n\tworld\u00a0", expect: "hello\nworld" },
    {
      name: "edge: start only, blank lines kept",
      input: "\n   a  \n",
      opts: { ends: "start", whole: false },
      expect: "\na  \n",
    },
    { name: "edge: end only, CRLF kept", input: "a  \r\n  b\t\r\n", opts: { ends: "end" }, expect: "a\r\n  b" },
  ],
};
export default def;
