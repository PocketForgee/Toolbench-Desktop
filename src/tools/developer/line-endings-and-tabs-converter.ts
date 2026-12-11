import type { ToolDef } from "../../core/types";

type Opt = {
  eol: "keep" | "lf" | "crlf" | "cr";
  tabs: "keep" | "spaces" | "tabs";
  width: "2" | "4" | "8";
  trim: boolean;
};

/** Tabs to spaces, honouring tab stops so columns stay aligned. */
function expand(line: string, w: number) {
  let out = "";
  for (const c of line) out += c === "\t" ? " ".repeat(w - (out.length % w)) : c;
  return out;
}

const def: ToolDef<string, string, Opt> = {
  id: "line-endings-and-tabs-converter",
  name: "Line Endings & Tabs Converter",
  category: "Developer",
  template: "converter",
  keywords: ["line endings", "crlf", "lf", "eol", "tabs to spaces", "indentation", "dos2unix"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Switches line endings between LF, CRLF and CR, and indentation between tabs and spaces.",
  options: {
    defaults: { eol: "lf", tabs: "keep", width: "4", trim: false },
    fields: [
      {
        key: "eol",
        label: "Line endings",
        type: "segmented",
        choices: [
          ["lf", "LF (Unix)"],
          ["crlf", "CRLF (Windows)"],
          ["cr", "CR"],
          ["keep", "Keep"],
        ],
      },
      {
        key: "tabs",
        label: "Indentation",
        type: "segmented",
        choices: [
          ["keep", "Keep"],
          ["spaces", "Tabs → spaces"],
          ["tabs", "Spaces → tabs"],
        ],
      },
      {
        key: "width",
        label: "Tab width",
        type: "segmented",
        choices: [
          ["2", "2"],
          ["4", "4"],
          ["8", "8"],
        ],
        when: (o) => o.tabs !== "keep",
      },
      { key: "trim", label: "Remove trailing spaces", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text) return "";
    const w = o.width === "2" ? 2 : o.width === "8" ? 8 : 4;
    const eol = text.match(/\r\n|\r|\n/)?.[0] ?? "\n";
    const nl = o.eol === "crlf" ? "\r\n" : o.eol === "cr" ? "\r" : o.eol === "keep" ? eol : "\n";
    const lines = text.split(/\r\n|\r|\n/).map((l) => {
      if (o.tabs === "spaces") l = expand(l, w);
      // Only leading spaces become tabs; tabs inside a line would shift columns.
      if (o.tabs === "tabs")
        l = l.replace(/^ +/, (s) => "\t".repeat(Math.floor(s.length / w)) + " ".repeat(s.length % w));
      return o.trim === true ? l.replace(/[ \t]+$/, "") : l;
    });
    return lines.join(nl);
  },
  examples: [
    { name: "CRLF to LF", input: "a\r\nb\r\n", expect: "a\nb\n" },
    {
      name: "edge: tabs to spaces keep columns",
      input: "\tx\ty\nab\tz",
      opts: { tabs: "spaces", width: "4" },
      expect: "    x   y\nab  z",
    },
    {
      name: "edge: leading spaces to tabs, CRLF out",
      input: "    a\n      b  ",
      opts: { tabs: "tabs", eol: "crlf", trim: true },
      expect: "\ta\r\n\t  b",
    },
  ],
};
export default def;
