import type { ToolDef } from "../../core/types";
import { mdToHtml } from "./markdown-to-html";

type Opt = { theme: "light" | "dark" };

export const CSS = (dark: boolean) => `
body{font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;margin:0;padding:16px 20px;color:${dark ? "#e6e6e6" : "#1f2328"};background:${dark ? "#0d1117" : "#fff"};overflow-wrap:break-word}
h1,h2{border-bottom:1px solid ${dark ? "#30363d" : "#d1d9e0"};padding-bottom:.3em}h1,h2,h3,h4{line-height:1.25;margin:1.2em 0 .6em}
a{color:${dark ? "#4493f8" : "#0969da"}}code,pre{font-family:ui-monospace,Consolas,monospace;font-size:85%;background:${dark ? "#161b22" : "#f6f8fa"};border-radius:6px}
code{padding:.2em .4em}pre{padding:12px;overflow:auto}pre code{padding:0;background:none}
blockquote{margin:0;padding:0 1em;color:${dark ? "#9198a1" : "#59636e"};border-left:.25em solid ${dark ? "#3d444d" : "#d1d9e0"}}
table{border-collapse:collapse}td,th{border:1px solid ${dark ? "#3d444d" : "#d1d9e0"};padding:6px 13px}img{max-width:100%}hr{border:0;border-top:1px solid ${dark ? "#30363d" : "#d1d9e0"}}`;

let last: [md: string, html: string] | undefined;

const def: ToolDef<string, string, Opt> = {
  id: "markdown-preview",
  name: "Markdown Preview",
  category: "Text & writing",
  template: "text",
  keywords: [
    "markdown preview",
    "md viewer",
    "readme preview",
    "render markdown",
    "markdown reader",
    "github markdown",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Renders Markdown as it looks on GitHub, live as you type, with a word count and an outline of the headings. Pictures from the internet don't load; this app stays offline.",
  options: {
    defaults: { theme: "light" },
    fields: [
      {
        key: "theme",
        label: "Look",
        type: "segmented",
        choices: [
          ["light", "Light"],
          ["dark", "Dark"],
        ],
      },
    ],
  },
  async run(md) {
    if (!md.trim()) return "";
    // The preview is drawn right after run with the same text; keep its HTML for it.
    last = [md, await mdToHtml(md)];
    const lines = md.replace(/```[\s\S]*?```/g, "").split("\n");
    const heads = lines
      .filter((l) => /^#{1,6}\s/.test(l))
      .map((l) => `${"  ".repeat(l.indexOf(" ") - 1)}${l.replace(/^#+\s+/, "").replace(/\s+#+\s*$/, "")}`);
    const plain = md
      .replace(/```[\s\S]*?```/g, "")
      .replace(/\]\([^)]*\)/g, "]")
      .replace(/<[^>]+>/g, " ");
    const words = (plain.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
    const links = (md.match(/\]\([^)]+\)/g) ?? []).length;
    return [
      `${words.toLocaleString("en")} words · ${heads.length} heading${heads.length === 1 ? "" : "s"} · ${links} link${links === 1 ? "" : "s"} · about ${Math.max(1, Math.round(words / 230))} min to read`,
      ...(heads.length ? ["", "Outline:", ...heads] : []),
    ].join("\n");
  },
  preview: (_, o, md) =>
    last?.[0] === md
      ? [
          {
            style: { minHeight: "50vh" },
            label: "Preview",
            doc: `<!DOCTYPE html><meta charset="utf-8"><style>${CSS(o.theme === "dark")}</style>${last[1]}`,
          },
        ]
      : [],
  examples: [
    {
      name: "outline and counts",
      input: "# Guide\n\nSome text with [a link](https://x.dev).\n\n## Install\n\nRun it.\n\n```\n# not a heading\n```",
      expect: "9 words · 2 headings · 1 link · about 1 min to read\n\nOutline:\nGuide\n  Install",
    },
    {
      name: "edge: no headings",
      input: "just words here",
      expect: "3 words · 0 headings · 0 links · about 1 min to read",
    },
    { name: "edge: empty", input: "  ", expect: "" },
  ],
};
export default def;
