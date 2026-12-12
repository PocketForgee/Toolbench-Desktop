import { ToolError, type ToolDef } from "../../core/types";
import { htmlEncode } from "../_lib/codec";
import { attrsOf, isEl, type Node } from "../_lib/markup";
import { int } from "../_lib/random";
import { CHECKER, svgSrc } from "../_lib/svg";
import { svgRoot } from "./svg-viewer";

type Opt = { precision: number; ids: boolean; title: boolean; responsive: boolean };

const EDITOR = /^(inkscape|sodipodi|sketch|serif|figma|dc|cc|rdf|i|x|graph|a):/;
const NUMERIC = new Set([
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "width",
  "height",
  "stroke-width",
  "fx",
  "fy",
  "dx",
  "dy",
]);

export function num(n: number, p: number) {
  let s = String(+n.toFixed(p));
  if (s === "-0") s = "0";
  return s.replace(/^(-?)0\./, "$1.");
}

/** Path data tokens; arc flags are read as single digits because they may be packed (a1 1 0 012 2). */
export function pathTokens(d: string): string[] {
  const out: string[] = [];
  const num = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
  let cmd = "",
    arg = 0;
  for (let i = 0; i < d.length;) {
    const c = d[i]!;
    if (/[\s,]/.test(c)) {
      i++;
    } else if (/[MmLlHhVvCcSsQqTtAaZz]/.test(c)) {
      out.push(c);
      cmd = c;
      arg = 0;
      i++;
    } else if ((cmd === "a" || cmd === "A") && (arg % 7 === 3 || arg % 7 === 4)) {
      if (c !== "0" && c !== "1") throw new ToolError(`An arc flag must be 0 or 1, not "${c}", in the path data.`);
      out.push(c);
      arg++;
      i++;
    } else {
      num.lastIndex = i;
      const m = num.exec(d);
      if (!m) throw new ToolError(`The path data has "${c}" where a number should be.`);
      out.push(m[0]);
      arg++;
      i += m[0].length;
    }
  }
  return out;
}

/** Path data with rounded numbers and the fewest separators. Commands are kept as written. */
export function minifyPath(d: string, p: number) {
  let out = "";
  let prev = "";
  for (const t of pathTokens(d)) {
    const isCmd = /[a-z]/i.test(t);
    const v = isCmd ? t : num(Number(t), p);
    if (!isCmd && prev && !/[a-z]/i.test(prev) && !(v.startsWith("-") || (v.startsWith(".") && prev.includes("."))))
      out += " ";
    out += v;
    prev = v;
  }
  return out;
}

const numList = (s: string, p: number) =>
  s
    .trim()
    .split(/[\s,]+/)
    .map((x) => (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(x) ? num(Number(x), p) : x))
    .join(" ");

function optimize(nodes: Node[], o: Opt, used: Set<string>, keepText = false): string {
  let out = "";
  for (const n of nodes) {
    if (!isEl(n)) {
      if (n.t === "text") out += keepText ? n.raw : n.raw.trim() ? n.raw.replace(/\s+/g, " ") : "";
      else if (n.t === "cdata") out += n.raw;
      continue;
    }
    const name = n.open.name;
    if (EDITOR.test(name) || name === "metadata" || (!o.title && (name === "title" || name === "desc"))) continue;
    const attrs: [string, string][] = [];
    for (const [k, v0] of attrsOf(n.open)) {
      let v = v0.trim().replace(/\s+/g, " ");
      if (
        EDITOR.test(k) ||
        /^xmlns:(inkscape|sodipodi|sketch|serif|figma|dc|cc|rdf|i|x|graph|a)$/.test(k) ||
        k === "version" ||
        k === "enable-background" ||
        k === "data-name"
      )
        continue;
      if (k === "id" && o.ids && !used.has(v)) continue;
      if (k === "d") v = minifyPath(v, o.precision);
      else if (k === "points" || k === "viewBox") v = numList(v, o.precision);
      else if (NUMERIC.has(k) && /^[-+]?[\d.]+(e[-+]?\d+)?(px)?$/i.test(v)) v = num(parseFloat(v), o.precision);
      else if (k === "transform")
        v = v.replace(/[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/gi, (x) => num(Number(x), o.precision));
      else if (k === "style") v = v.replace(/\s*([:;])\s*/g, "$1").replace(/;$/, "");
      attrs.push([k, v]);
    }
    if (name === "svg" && o.responsive) {
      const w = attrs.find(([k]) => k === "width")?.[1];
      const h = attrs.find(([k]) => k === "height")?.[1];
      if (!attrs.some(([k]) => k === "viewBox") && w && h && /^[\d.]+$/.test(w) && /^[\d.]+$/.test(h))
        attrs.push(["viewBox", `0 0 ${w} ${h}`]);
      for (const k of ["width", "height"]) {
        const i = attrs.findIndex(([x]) => x === k);
        if (i >= 0) attrs.splice(i, 1);
      }
    }
    const inner = optimize(
      n.kids,
      o,
      used,
      keepText || name === "text" || name === "style" || name === "script" || name === "tspan",
    );
    // A group without attributes adds nothing: keep its children only. Empty groups and defs go.
    if ((name === "g" && !attrs.length) || ((name === "g" || name === "defs") && !inner)) {
      out += inner;
      continue;
    }
    const a = attrs.map(([k, v]) => ` ${k}="${htmlEncode(v)}"`).join("");
    out += inner ? `<${name}${a}>${inner}</${name}>` : `<${name}${a}/>`;
  }
  return out;
}

/** ids that something points to: url(#id), href="#id", or a CSS selector in <style>. */
function usedIds(src: string) {
  const used = new Set<string>();
  for (const m of src.matchAll(/url\(\s*['"]?#([^'")\s]+)|href\s*=\s*["']#([^"']+)|#([\w-]+)/g))
    used.add(m[1] ?? m[2] ?? m[3]!);
  return used;
}

const def: ToolDef<string, string, Opt> = {
  id: "svg-optimizer",
  name: "SVG Optimizer",
  category: "Design",
  template: "text",
  keywords: ["svg optimizer", "minify svg", "compress svg", "svgo", "clean svg", "reduce svg size"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Shrinks SVG files: drops editor junk from Inkscape, Illustrator, Sketch and Figma, comments, metadata, unused ids and empty groups, rounds numbers and tightens path data. The preview shows the result so you can check nothing moved.",
  options: {
    defaults: { precision: 2, ids: true, title: true, responsive: false },
    fields: [
      { key: "precision", label: "Decimal places", type: "slider", min: 0, max: 5 },
      { key: "ids", label: "Remove unused ids", type: "toggle" },
      { key: "title", label: "Keep title and description", type: "toggle", hint: "Screen readers read the title" },
      { key: "responsive", label: "Remove width and height (scales to fit)", type: "toggle" },
    ],
  },
  async run(src, o) {
    if (!src.trim()) return "";
    if (src.length > 5_000_000) throw new ToolError("This SVG is over 5 MB. Try a smaller file.");
    const { nodes } = svgRoot(src);
    const opt: Opt = {
      precision: int(o.precision, 0, 5, 2),
      ids: o.ids !== false,
      title: o.title !== false,
      responsive: o.responsive === true,
    };
    return optimize(nodes, opt, usedIds(src));
  },
  preview(out, _, src) {
    const a = new TextEncoder().encode(src).length,
      b = new TextEncoder().encode(out).length;
    return [
      {
        src: svgSrc(src),
        label: `Before, ${a.toLocaleString("en")} bytes`,
        style: { minHeight: "160px", padding: "12px", ...CHECKER },
      },
      {
        src: svgSrc(out),
        label: `After, ${b.toLocaleString("en")} bytes (−${a ? Math.round((1 - b / a) * 100) : 0}%)`,
        style: { minHeight: "160px", padding: "12px", ...CHECKER },
      },
    ];
  },
  examples: [
    {
      name: "an Inkscape export",
      input: `<?xml version="1.0" encoding="UTF-8"?>
<!-- Created with Inkscape -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="100" height="100" viewBox="0 0 100 100" version="1.1" inkscape:version="1.3">
  <metadata id="metadata1"/>
  <g id="layer1">
    <g>
      <path id="path1" d="M 10.123456,20.5 L 30.000,40.25 Z" fill="#ff0000"/>
    </g>
  </g>
</svg>`,
      expect:
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><path d="M10.12 20.5L30 40.25Z" fill="#ff0000"/></svg>',
    },
    {
      name: "edge: referenced ids and gradients are kept",
      input:
        '<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g1"><stop offset="0"/></linearGradient></defs><rect width="10" height="10" fill="url(#g1)"/></svg>',
      expect: (s) => s.includes('id="g1"') && s.includes("url(#g1)"),
    },
    {
      name: "edge: responsive and tight numbers",
      input: '<svg width="24" height="24"><path d="M0.5 -0.5 L 1.25 .75"/></svg>',
      opts: { responsive: true, precision: 1 },
      expect: '<svg viewBox="0 0 24 24"><path d="M.5-.5L1.3.8"/></svg>',
    },
    { name: "invalid: not SVG", input: "<p>hi</p>", error: "root isn't <svg>" },
  ],
};
export default def;
