import type { ToolDef } from "../../core/types";

type Opt = { images: boolean; format: "list" | "urls" | "csv" };

type Link = { text: string; url: string; image: boolean };

export function mdLinks(md: string): Link[] {
  const out: Link[] = [];
  // Code spans and fenced blocks hold examples, not links.
  const src = md.replace(/^ {0,3}(`{3,}|~{3,})[\s\S]*?^ {0,3}\1/gm, "").replace(/`[^`\n]*`/g, "");
  const refs = new Map<string, string>();
  for (const m of src.matchAll(/^ {0,3}\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+["'(].*["')])?\s*$/gm))
    refs.set(m[1]!.toLowerCase(), m[2]!);
  const re =
    /(!?)\[((?:[^\][]|\[[^\]]*\])*)\](?:\(\s*<?([^)\s>]*)>?(?:\s+["'(][^)]*["')])?\s*\)|\[([^\]]*)\])|<(https?:\/\/[^>\s]+)>/g;
  for (const m of src.matchAll(re)) {
    if (m[5]) out.push({ text: m[5], url: m[5], image: false });
    else {
      const url = m[3] ?? refs.get((m[4] || m[2]!).toLowerCase());
      if (url !== undefined)
        out.push({ text: m[2]!.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1"), url, image: m[1] === "!" });
    }
  }
  return out;
}

const csv = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

const def: ToolDef<string, string, Opt> = {
  id: "markdown-link-extractor",
  name: "Markdown Link Extractor",
  category: "Text & writing",
  template: "text",
  keywords: ["markdown links", "extract links", "readme links", "link checker list", "reference links"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Every link in a Markdown file with its text: inline, reference-style and <autolinks>, images optional. Links inside code are skipped.",
  options: {
    defaults: { images: false, format: "list" },
    fields: [
      { key: "images", label: "Include images", type: "toggle" },
      {
        key: "format",
        label: "Show as",
        type: "segmented",
        choices: [
          ["list", "Text → link"],
          ["urls", "Links only"],
          ["csv", "CSV"],
        ],
      },
    ],
  },
  async run(md, o) {
    const links = mdLinks(md).filter((l) => o.images === true || !l.image);
    if (!links.length) return "";
    if (o.format === "urls") return [...new Set(links.map((l) => l.url))].join("\n");
    if (o.format === "csv") return ["text,url", ...links.map((l) => `${csv(l.text)},${csv(l.url)}`)].join("\n");
    return links.map((l) => `${l.text || "(no text)"} → ${l.url}`).join("\n");
  },
  examples: [
    {
      name: "a README",
      input:
        'See the [docs](https://x.dev/docs "Docs") and [guide][g].\n![logo](logo.png)\n`[not](a-link)`\n<https://x.dev>\n\n[g]: https://x.dev/guide',
      expect: "docs → https://x.dev/docs\nguide → https://x.dev/guide\nhttps://x.dev → https://x.dev",
    },
    {
      name: "edge: images, links only",
      input: "![a](1.png) [b](2.html) [c](2.html)",
      opts: { images: true, format: "urls" },
      expect: "1.png\n2.html",
    },
    {
      name: "edge: CSV quoting",
      input: '[Hello, "world"](u)',
      opts: { format: "csv" },
      expect: 'text,url\n"Hello, ""world""",u',
    },
  ],
};
export default def;
