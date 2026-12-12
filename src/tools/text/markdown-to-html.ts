import type { ToolDef } from "../../core/types";
import { htmlEncode } from "../_lib/codec";
import { slugger } from "./markdown-toc-generator";

type Opt = { raw: boolean; breaks: boolean; ids: boolean; page: boolean };

/** Markdown → HTML with marked (GitHub flavour). Raw HTML is escaped unless allowed, so pasted pages can't run script. */
export async function mdToHtml(src: string, o: Partial<Opt> = {}) {
  const { Marked } = await import("marked");
  const slug = slugger();
  const m = new Marked({ gfm: true, breaks: o.breaks === true, async: false });
  m.use({
    renderer: {
      html: (t) => (o.raw === true ? t.text : htmlEncode(t.text)),
      heading(t) {
        const inner = this.parser.parseInline(t.tokens);
        return o.ids === false
          ? `<h${t.depth}>${inner}</h${t.depth}>\n`
          : `<h${t.depth} id="${slug(t.text)}">${inner}</h${t.depth}>\n`;
      },
      link(t) {
        const href = /^\s*(javascript|vbscript|data):/i.test(t.href) && o.raw !== true ? "#" : t.href;
        const title = t.title ? ` title="${htmlEncode(t.title)}"` : "";
        return `<a href="${htmlEncode(href)}"${title}>${this.parser.parseInline(t.tokens)}</a>`;
      },
    },
  });
  return (m.parse(src) as string).trimEnd();
}

const def: ToolDef<string, string, Opt> = {
  id: "markdown-to-html",
  name: "Markdown to HTML",
  category: "Text & writing",
  template: "text",
  keywords: ["markdown to html", "md to html", "convert markdown", "gfm", "readme to html", "markdown converter"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Converts Markdown, including GitHub tables, task lists and fenced code, into clean HTML. Raw HTML in the Markdown is escaped unless you allow it.",
  options: {
    defaults: { raw: false, breaks: false, ids: true, page: false },
    fields: [
      { key: "ids", label: "Heading ids for links", type: "toggle" },
      { key: "breaks", label: "Line breaks become <br>", type: "toggle" },
      { key: "raw", label: "Allow raw HTML", type: "toggle", hint: "Only for Markdown you trust" },
      { key: "page", label: "Full HTML page", type: "toggle" },
    ],
  },
  async run(md, o) {
    if (!md.trim()) return "";
    const body = await mdToHtml(md, o);
    if (o.page !== true) return body;
    const title = /<h1[^>]*>(.*?)<\/h1>/.exec(body)?.[1]?.replace(/<[^>]+>/g, "") ?? "Document";
    return `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${title}</title>\n</head>\n<body>\n${body}\n</body>\n</html>`;
  },
  examples: [
    {
      name: "headings, emphasis and a list",
      input: "# Hello World\n\nSome **bold** and *italic*.\n\n- one\n- two",
      expect:
        '<h1 id="hello-world">Hello World</h1>\n<p>Some <strong>bold</strong> and <em>italic</em>.</p>\n<ul>\n<li>one</li>\n<li>two</li>\n</ul>',
    },
    {
      name: "edge: raw HTML and script links are made safe",
      input: "<script>alert(1)</script>\n\n[x](javascript:alert(1))",
      expect: (s) => s.includes("&lt;script&gt;") && s.includes('<a href="#">x</a>') && !s.includes("<script>"),
    },
    {
      name: "edge: GitHub table",
      input: "| a | b |\n|---|--:|\n| 1 | 2 |",
      expect: (s) => s.includes("<table>") && s.includes('<td align="right">2</td>'),
    },
    {
      name: "edge: full page takes the h1 as title",
      input: "# Notes",
      opts: { page: true },
      expect: (s) => s.includes("<title>Notes</title>") && s.startsWith("<!DOCTYPE html>"),
    },
  ],
};
export default def;
