import type { ToolDef } from "../../core/types";

type Opt = { quotes: boolean; spaces: boolean; blank: boolean; invisible: boolean; joinLines: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "text-cleaner",
  name: "Text Cleaner",
  category: "Text & writing",
  template: "text",
  keywords: ["clean text", "tidy text", "fix pasted text", "remove formatting", "normalize whitespace", "pdf text fix"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Tidies text pasted from PDFs, email and the web in one go: hidden characters out, spaces and blank lines evened, quotes made plain, and lines broken mid-sentence joined back up.",
  options: {
    defaults: { quotes: true, spaces: true, blank: true, invisible: true, joinLines: false },
    fields: [
      { key: "invisible", label: "Remove hidden characters", type: "toggle" },
      { key: "spaces", label: "One space between words, none at line ends", type: "toggle" },
      { key: "blank", label: "At most one blank line", type: "toggle" },
      { key: "quotes", label: "Plain quotes and dashes", type: "toggle" },
      { key: "joinLines", label: "Join lines broken mid-sentence (from PDFs)", type: "toggle" },
    ],
  },
  async run(text, o) {
    let t = text.replace(/\r\n?/g, "\n");
    if (o.invisible !== false)
      t = t
        .replace(/[\u200b\u2060\ufeff\u00ad\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
        .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000\t]/g, " ");
    if (o.quotes !== false)
      t = t
        .replace(/[‘’‚‛′]/g, "'")
        .replace(/[“”„‟″]/g, '"')
        .replace(/[–‒−]/g, "-")
        .replace(/—/g, " - ")
        .replace(/…/g, "...");
    // PDF line breaks: join a line to the next unless it ends a sentence or the next starts a list item.
    if (o.joinLines === true)
      t = t
        .replace(/([^\n.!?:;])\n(?![\n\s]*(?:[-*•]|\d+[.)])\s)(?=[^\n])/g, "$1 ")
        .replace(/(\w)- (\p{Ll})/gu, "$1$2");
    if (o.spaces !== false) t = t.replace(/[^\S\n]+/g, " ").replace(/^ +| +$/gm, "");
    if (o.blank !== false) t = t.replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
    return t;
  },
  examples: [
    {
      name: "pasted mess",
      input: "  “Hello”\u00a0\u00a0world\u200b —  ok  \n\n\n\nNext   line\t ",
      expect: '"Hello" world - ok\n\nNext line',
    },
    {
      name: "edge: PDF lines joined, lists kept",
      input: "This sentence was\nbroken by the PDF and hyphen-\nated words too.\n- item one\n- item two",
      opts: { joinLines: true },
      expect: "This sentence was broken by the PDF and hyphenated words too.\n- item one\n- item two",
    },
    {
      name: "edge: everything off",
      input: " a  b ",
      opts: { quotes: false, spaces: false, blank: false, invisible: false },
      expect: " a  b ",
    },
  ],
};
export default def;
