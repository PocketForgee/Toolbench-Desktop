import { ToolError, type ToolDef } from "../../core/types";
import { htmlDecode } from "../_lib/codec";
import { htmlTokens } from "../_lib/markup";

type Opt = { bullet: "-" | "*"; heading: "atx" | "setext" };
type El = { name: string; attrs: Record<string, string>; kids: (El | string)[] };

const VOID = new Set("area base br col embed hr img input link meta source track wbr".split(" "));
const DROP = new Set("script style head title noscript template svg iframe object button select form nav".split(" "));
const BLOCK = new Set(
  "p div section article header footer main aside figure figcaption address details summary".split(" "),
);

function tree(src: string): El {
  const root: El = { name: "#root", attrs: {}, kids: [] };
  const stack = [root];
  for (const t of htmlTokens(src)) {
    const top = stack.at(-1)!;
    if (t.k === "text") top.kids.push(htmlDecode(t.v));
    else if (t.k === "raw") {
      if (t.name !== "pre") continue;
      const lang = /class=["'][^"']*language-([\w+#-]+)/.exec(t.v)?.[1];
      if (lang) top.attrs.lang = lang;
      top.kids.push(htmlDecode(t.v.replace(/<[^>]+>/g, "")));
    } else if (t.k === "tag") {
      const name = t.name!;
      if (t.close) {
        const i = stack.map((e) => e.name).lastIndexOf(name);
        if (i > 0) stack.length = i;
        continue;
      }
      const attrs: Record<string, string> = {};
      for (const m of t.v.matchAll(/\s([^\s"'>/=]+)(?:=("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g))
        attrs[m[1]!.toLowerCase()] = htmlDecode((m[2] ?? "").replace(/^["']|["']$/g, ""));
      // A new <li>, <p>, <tr> or cell closes an open one, unless a nested list or table started since.
      const names = stack.map((e) => e.name);
      const last = (...n: string[]) => Math.max(...n.map((x) => names.lastIndexOf(x)));
      const scope: Record<string, string[]> = {
        li: ["ul", "ol"],
        tr: ["table", "tbody", "thead"],
        td: ["tr"],
        th: ["tr"],
        p: [],
      };
      if (Object.hasOwn(scope, name)) {
        const i = name === "td" || name === "th" ? last("td", "th") : last(name);
        if (i > 0 && i > last(...scope[name]!, "#none") && (name !== "p" || i === stack.length - 1)) stack.length = i;
      }
      const el: El = { name, attrs, kids: [] };
      stack.at(-1)!.kids.push(el);
      if (!VOID.has(name) && !/\/>$/.test(t.v)) stack.push(el);
    }
  }
  return root;
}

const esc = (s: string) => s.replace(/([\\`*_[\]])/g, "\\$1").replace(/^(\s*)([#>+-]|\d+\.)(\s)/gm, "$1\\$2$3");

function inline(n: El | string, o: Opt): string {
  if (typeof n === "string") return esc(n.replace(/\s+/g, " "));
  const kids = () => n.kids.map((k) => inline(k, o)).join("");
  switch (n.name) {
    case "br":
      return "  \n";
    case "strong":
    case "b": {
      const t = kids().trim();
      return t ? `**${t}**` : "";
    }
    case "em":
    case "i": {
      const t = kids().trim();
      return t ? `*${t}*` : "";
    }
    case "del":
    case "s":
    case "strike":
      return `~~${kids().trim()}~~`;
    case "code": {
      const t = textOf(n);
      const fence = t.includes("`") ? "``" : "`";
      return `${fence}${t}${fence}`;
    }
    case "a": {
      const t = kids().trim();
      const href = n.attrs.href ?? "";
      if (!href || href.startsWith("javascript:")) return t;
      return `[${t || href}](${href.replace(/ /g, "%20")}${n.attrs.title ? ` "${n.attrs.title.replace(/"/g, '\\"')}"` : ""})`;
    }
    case "img":
      return `![${(n.attrs.alt ?? "").replace(/[[\]]/g, "")}](${(n.attrs.src ?? "").replace(/ /g, "%20")})`;
    default:
      return DROP.has(n.name) ? "" : kids();
  }
}

const textOf = (n: El | string): string => (typeof n === "string" ? n : n.kids.map(textOf).join(""));

function blocks(n: El, o: Opt, depth = 0): string[] {
  const out: string[] = [];
  let line = "";
  const flush = () => {
    const t = line.replace(/[ \t]+(?!\n)/g, " ").trim();
    if (t) out.push(t);
    line = "";
  };
  for (const k of n.kids) {
    if (typeof k === "string" || !isBlock(k.name)) {
      line += inline(k, o);
      continue;
    }
    flush();
    const name = k.name;
    if (DROP.has(name)) continue;
    if (/^h[1-6]$/.test(name)) {
      const t = k.kids
        .map((x) => inline(x, o))
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      const lvl = Number(name[1]);
      if (o.heading === "setext" && lvl <= 2)
        out.push(`${t}\n${(lvl === 1 ? "=" : "-").repeat(Math.max(3, t.length))}`);
      else out.push(`${"#".repeat(lvl)} ${t}`);
    } else if (name === "hr") out.push("---");
    else if (name === "pre") {
      const lang = k.attrs.lang ?? "";
      const code = textOf(k).replace(/\n$/, "");
      const fence = code.includes("```") ? "~~~" : "```";
      out.push(`${fence}${lang}\n${code}\n${fence}`);
    } else if (name === "blockquote") out.push(blocks(k, o, depth).join("\n\n").replace(/^/gm, "> "));
    else if (name === "ul" || name === "ol") out.push(list(k, o, depth));
    else if (name === "table") out.push(table(k, o));
    else out.push(...blocks(k, o, depth));
  }
  flush();
  return out;
}

const isBlock = (name: string) =>
  BLOCK.has(name) ||
  DROP.has(name) ||
  /^h[1-6]$/.test(name) ||
  ["hr", "pre", "blockquote", "ul", "ol", "table", "li", "body", "html"].includes(name);

function list(k: El, o: Opt, depth: number): string {
  let i = Number(k.attrs.start) || 1;
  return k.kids
    .filter((x): x is El => typeof x !== "string" && x.name === "li")
    .map((li) => {
      const mark = k.name === "ol" ? `${i++}.` : o.bullet;
      const pad = " ".repeat(mark.length + 1);
      const body = blocks(li, o, depth + 1).join("\n");
      return `${mark} ${body.replace(/\n/g, `\n${pad}`)}`;
    })
    .join("\n");
}

function table(k: El, o: Opt): string {
  const rows: El[] = [];
  const walk = (e: El) => e.kids.forEach((x) => typeof x !== "string" && (x.name === "tr" ? rows.push(x) : walk(x)));
  walk(k);
  const cells = rows.map((r) =>
    r.kids
      .filter((x): x is El => typeof x !== "string" && (x.name === "td" || x.name === "th"))
      .map((c) =>
        c.kids
          .map((x) => inline(x, o))
          .join("")
          .replace(/\s+/g, " ")
          .trim()
          .replace(/\|/g, "\\|"),
      ),
  );
  if (!cells.length) return "";
  const w = Math.max(...cells.map((r) => r.length));
  const row = (r: string[]) => `| ${Array.from({ length: w }, (_, i) => r[i] ?? "").join(" | ")} |`;
  return [row(cells[0]!), `|${" --- |".repeat(w)}`, ...cells.slice(1).map(row)].join("\n");
}

const def: ToolDef<string, string, Opt> = {
  id: "html-to-markdown",
  name: "HTML to Markdown",
  category: "Text & writing",
  template: "text",
  keywords: ["html to markdown", "html to md", "convert html", "web page to markdown", "html converter", "turndown"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns HTML into clean Markdown: headings, bold and italic, links, images, lists, quotes, code blocks and tables. Scripts, styles and forms are dropped.",
  options: {
    defaults: { bullet: "-", heading: "atx" },
    fields: [
      {
        key: "bullet",
        label: "Bullets",
        type: "segmented",
        choices: [
          ["-", "- dash"],
          ["*", "* star"],
        ],
      },
      {
        key: "heading",
        label: "Headings",
        type: "segmented",
        choices: [
          ["atx", "# Hash"],
          ["setext", "Underlined"],
        ],
      },
    ],
  },
  async run(html, o) {
    if (!html.trim()) return "";
    if (html.length > 5_000_000) throw new ToolError("This page is over 5 MB. Paste a smaller part.");
    const opt: Opt = { bullet: o.bullet === "*" ? "*" : "-", heading: o.heading === "setext" ? "setext" : "atx" };
    return blocks(tree(html), opt)
      .join("\n\n")
      .replace(/\n{3,}/g, "\n\n");
  },
  examples: [
    {
      name: "a short article",
      input: '<h1>Title</h1><p>Some <b>bold</b> and <a href="https://x.dev">a link</a>.</p><ul><li>one<li>two</ul>',
      expect: "# Title\n\nSome **bold** and [a link](https://x.dev).\n\n- one\n- two",
    },
    {
      name: "edge: code, quote and table",
      input:
        '<pre><code class="language-js">let a = 1 &lt; 2;\n</code></pre><blockquote><p>Quoted</p></blockquote><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>',
      expect: "```js\nlet a = 1 < 2;\n```\n\n> Quoted\n\n| A | B |\n| --- | --- |\n| 1 | 2 |",
    },
    {
      name: "edge: nested list and dropped script",
      input: "<script>x()</script><ol><li>first<ul><li>inner</li></ul></li><li>second</li></ol>",
      expect: "1. first\n   - inner\n2. second",
    },
    {
      name: "edge: Markdown characters in text are escaped",
      input: "<p>2 * 3 = [six]</p>",
      expect: "2 \\* 3 = \\[six\\]",
    },
  ],
};
export default def;
