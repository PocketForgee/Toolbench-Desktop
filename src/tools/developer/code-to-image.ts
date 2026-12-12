import { ToolError, type ToolDef } from "../../core/types";
import { svgSrc } from "../_lib/svg";

type Theme = { bg: string; win: string; ink: string; kw: string; str: string; num: string; com: string; dim: string };
const THEMES: Record<string, Theme> = {
  paper: {
    bg: "#F7F2E8",
    win: "#FFFDF8",
    ink: "#2B2838",
    kw: "#6E4FA3",
    str: "#2F7050",
    num: "#A9581A",
    com: "#8A8498",
    dim: "#C9C2B4",
  },
  night: {
    bg: "#2B2838",
    win: "#1D1B26",
    ink: "#EDE8F5",
    kw: "#C6AEF2",
    str: "#A6D9B4",
    num: "#F2C48D",
    com: "#8C879E",
    dim: "#4A4658",
  },
  sky: {
    bg: "#BFD6EE",
    win: "#FFFFFF",
    ink: "#1F2430",
    kw: "#3A55B4",
    str: "#2F7A4D",
    num: "#B2462E",
    com: "#7C8494",
    dim: "#D5DCE6",
  },
  rose: {
    bg: "#F3CFCF",
    win: "#FFFBFA",
    ink: "#2E2329",
    kw: "#9B3D6B",
    str: "#3E7456",
    num: "#A35A16",
    com: "#8E8088",
    dim: "#E8D6D6",
  },
};
const KW = new Set(
  "abstract and as async await break case catch class const continue def default defer del do elif else enum export extends false final finally fn for from func function go if impl import in interface is lambda let loop match mod module mut new nil none not null of or package pass private protected pub public raise return select self static struct super switch this throw throws trait true try type typeof undefined use var void where while with yield SELECT FROM WHERE INSERT INTO UPDATE DELETE JOIN ON AND OR NOT NULL AS ORDER BY GROUP LIMIT CREATE TABLE VALUES SET True False None".split(
    " ",
  ),
);
const TOKENS =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|(?<=^|\n)[ \t]*#(?!include|define|\[|!)[^\n]*|--[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b|\b0x[\da-f]+\b)|([A-Za-z_$][\w$]*)/gi;

type Run = [text: string, kind: keyof Theme];
/** Lines of coloured runs: comments, strings, numbers and keywords for most C-like languages, Python, Rust, Go and SQL. */
export function highlight(code: string): Run[][] {
  const runs: Run[] = [];
  let at = 0;
  for (const m of code.matchAll(TOKENS)) {
    if (m.index > at) runs.push([code.slice(at, m.index), "ink"]);
    const kind: keyof Theme = m[1] ? "com" : m[2] ? "str" : m[3] ? "num" : KW.has(m[4]!) ? "kw" : "ink";
    runs.push([m[0], kind]);
    at = m.index + m[0].length;
  }
  if (at < code.length) runs.push([code.slice(at), "ink"]);
  const lines: Run[][] = [[]];
  for (const [t, k] of runs)
    t.split("\n").forEach((part, i) => {
      if (i) lines.push([]);
      if (!part) return;
      const line = lines.at(-1)!;
      const last = line.at(-1);
      // Neighbours of one colour share a tspan.
      if (last?.[1] === k) last[0] += part;
      else line.push([part, k]);
    });
  return lines;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Opt = { theme: keyof typeof THEMES; title: string; size: number; padding: number; numbers: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "code-to-image",
  name: "Code to Image",
  category: "Developer",
  template: "text",
  image: { name: "code", scale: 2 },
  keywords: [
    "code screenshot",
    "code to png",
    "carbon alternative",
    "share code image",
    "code snippet image",
    "pretty code picture",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns a code snippet into a crisp picture in a window frame, with colours for keywords, strings, numbers and comments. Save it as a PNG (twice the size, for sharp posts) or SVG.",
  options: {
    defaults: { theme: "paper", title: "", size: 15, padding: 48, numbers: false },
    fields: [
      {
        key: "theme",
        label: "Colours",
        type: "segmented",
        choices: Object.keys(THEMES).map((k) => [k, k[0]!.toUpperCase() + k.slice(1)] as [string, string]),
      },
      { key: "title", label: "Window title", type: "text" },
      { key: "size", label: "Text size", type: "slider", min: 11, max: 24, ends: ["Small", "Large"] },
      { key: "padding", label: "Margin", type: "slider", min: 16, max: 96, ends: ["Tight", "Roomy"] },
      { key: "numbers", label: "Line numbers", type: "toggle" },
    ],
  },
  async run(input, o) {
    const code = input.replace(/\t/g, "    ").replace(/\s+$/, "");
    if (!code) return "";
    const lines = highlight(code);
    if (lines.length > 300) throw new ToolError("That's over 300 lines: pick the part that matters.");
    const cols = Math.max(...code.split("\n").map((l) => [...l].length));
    if (cols > 200) throw new ToolError("A line is over 200 characters: wrap it first.");
    const t = THEMES[o.theme] ?? THEMES.paper!;
    const fs = Math.min(24, Math.max(11, Math.round(o.size) || 15));
    const pad = Math.min(96, Math.max(16, Math.round(o.padding) || 48));
    const cw = fs * 0.6;
    const lh = Math.round(fs * 1.6);
    const gutter = o.numbers ? (String(lines.length).length + 2) * cw : 0;
    const winW = Math.max(320, Math.ceil(gutter + cols * cw + 48));
    const winH = 44 + lines.length * lh + 24;
    const W = winW + pad * 2;
    const H = winH + pad * 2;
    const font = `font-family="ui-monospace, 'Cascadia Mono', Consolas, Menlo, monospace" font-size="${fs}"`;
    const rows = lines.map((runs, i) => {
      const y = pad + 44 + i * lh + fs;
      const num = o.numbers ? `<text x="${pad + 24}" y="${y}" fill="${t.com}">${i + 1}</text>` : "";
      const spans = runs.map(([s, k]) => `<tspan fill="${t[k]}">${esc(s)}</tspan>`).join("");
      return `${num}<text x="${pad + 24 + gutter}" y="${y}" xml:space="preserve">${spans}</text>`;
    });
    const title = o.title?.trim()
      ? `<text x="${W / 2}" y="${pad + 26}" text-anchor="middle" fill="${t.com}" font-family="system-ui, sans-serif" font-size="13">${esc(o.title.trim().slice(0, 80))}</text>`
      : "";
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
      `<rect width="${W}" height="${H}" fill="${t.bg}"/>`,
      `<rect x="${pad + 4}" y="${pad + 6}" width="${winW}" height="${winH}" rx="12" fill="${t.ink}" opacity="0.18"/>`,
      `<rect x="${pad}" y="${pad}" width="${winW}" height="${winH}" rx="12" fill="${t.win}" stroke="${t.dim}"/>`,
      ...["#E5736B", "#E9B949", "#6BBF7A"].map(
        (c, i) => `<circle cx="${pad + 22 + i * 20}" cy="${pad + 22}" r="6" fill="${c}"/>`,
      ),
      title,
      `<g ${font} fill="${t.ink}">`,
      ...rows,
      "</g>",
      "</svg>",
    ].join("\n");
  },
  preview: (out) => (out ? [{ style: { minHeight: "120px" }, src: svgSrc(out) }] : []),
  examples: [
    {
      name: "keywords, strings and numbers get their colours",
      input: 'const n = 42; // answer\nlet s = "hi";',
      expect: (o: unknown) =>
        String(o).includes('<tspan fill="#6E4FA3">const</tspan>') &&
        String(o).includes('<tspan fill="#A9581A">42</tspan>') &&
        String(o).includes('<tspan fill="#8A8498">// answer</tspan>') &&
        String(o).includes('<tspan fill="#2F7050">&quot;hi&quot;</tspan>') === false &&
        String(o).includes('<tspan fill="#2F7050">"hi"</tspan>'),
    },
    {
      name: "edge: < and & are escaped, a multi-line comment colours every line",
      input: "/* a\n b */ if (x < 1 && y) {}",
      opts: { theme: "night", numbers: true },
      expect: (o: unknown) =>
        String(o).includes("> (x &lt; </tspan>") &&
        String(o).includes("> &amp;&amp; y) {}</tspan>") &&
        String(o).includes('<tspan fill="#8C879E"> b */</tspan>'),
    },
    { name: "invalid: a 250-character line", input: "x".repeat(250), error: "200 characters" },
  ],
};
export default def;
