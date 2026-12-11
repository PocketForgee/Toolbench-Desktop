import type { ToolDef } from "../../core/types";
import { int } from "../_lib/random";

type Opt = { min: number; max: number; numbered: boolean; links: boolean };

/** GitHub's heading anchors: lower case, punctuation dropped, spaces to dashes, repeats get -1, -2. */
export function slugger() {
  const seen = new Map<string, number>();
  return (text: string) => {
    const base = text
      .toLowerCase()
      .replace(/<[^>]+>/g, "")
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
      .replace(/ /g, "-");
    const n = seen.get(base);
    seen.set(base, (n ?? -1) + 1);
    return n === undefined ? base : `${base}-${n + 1}`;
  };
}

/** Headings outside code fences: ATX (# Title) and setext (Title over === or ---). */
export function headings(md: string) {
  const out: { level: number; text: string }[] = [];
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(l);
    if (f) {
      if (!fence) fence = f[1]![0]!.repeat(f[1]!.length);
      else if (l.trim().startsWith(fence)) fence = null;
      continue;
    }
    if (fence) continue;
    const atx = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(l);
    if (atx) out.push({ level: atx[1]!.length, text: atx[2]!.trim() });
    else if (l.trim() && !/^ {0,3}[-*+>]|^ {4}/.test(l) && /^ {0,3}(=+|-+)[ \t]*$/.test(lines[i + 1] ?? "")) {
      out.push({ level: lines[i + 1]!.trim()[0] === "=" ? 1 : 2, text: l.trim() });
      i++;
    }
  }
  return out;
}

// Link text without its own markup: [text](url) → text, `code` and **bold** → their words.
const plainText = (s: string) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`~]/g, "");

const def: ToolDef<string, string, Opt> = {
  id: "markdown-toc-generator",
  name: "Markdown TOC Generator",
  category: "Text & writing",
  template: "text",
  keywords: ["table of contents", "markdown toc", "readme toc", "heading links", "github anchors"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A table of contents for a README or doc, linked with the same anchors GitHub makes. Headings inside code blocks are skipped.",
  options: {
    defaults: { min: 2, max: 3, numbered: false, links: true },
    fields: [
      { key: "min", label: "From heading level", type: "slider", min: 1, max: 6, ends: ["#", "######"] },
      { key: "max", label: "Down to level", type: "slider", min: 1, max: 6, ends: ["#", "######"] },
      { key: "numbered", label: "Numbered list", type: "toggle" },
      { key: "links", label: "Link each line", type: "toggle" },
    ],
  },
  async run(md, o) {
    const min = int(o.min, 1, 6, 2),
      max = Math.max(min, int(o.max, 1, 6, 3));
    const slug = slugger();
    const items = headings(md)
      .map((h) => ({ ...h, text: plainText(h.text), anchor: slug(plainText(h.text)) }))
      .filter((h) => h.level >= min && h.level <= max);
    if (!items.length) return "";
    const top = Math.min(...items.map((h) => h.level));
    return items
      .map(
        (h) =>
          `${"   ".slice(0, o.numbered === true ? 3 : 2).repeat(h.level - top)}${o.numbered === true ? "1." : "-"} ${o.links !== false ? `[${h.text}](#${h.anchor})` : h.text}`,
      )
      .join("\n");
  },
  examples: [
    {
      name: "a README",
      input:
        "# App\n\n## Install\n\n```sh\n# not a heading\n```\n\n### On Windows\n\n## Usage & FAQ\n\nSetup\n-----\n\n## Install",
      expect:
        "- [Install](#install)\n  - [On Windows](#on-windows)\n- [Usage & FAQ](#usage--faq)\n- [Setup](#setup)\n- [Install](#install-1)",
    },
    {
      name: "edge: numbered, no links",
      input: "# A\n## B `code`",
      opts: { min: 1, numbered: true, links: false },
      expect: "1. A\n   1. B code",
    },
    { name: "edge: no headings", input: "just text", expect: "" },
  ],
};
export default def;
