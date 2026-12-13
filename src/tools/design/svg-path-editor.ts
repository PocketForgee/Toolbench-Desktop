import { ToolError, type ToolDef } from "../../core/types";
import { CHECKER, svgSrc } from "../_lib/svg";

type Opt = { op: string; dx: number; dy: number; sx: number; sy: number; decimals: number };
export type Seg = { c: string; v: number[] };

const COUNT: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** Path data as absolute segments (commands keep their kind: H stays H). Arc flags may be written run together. */
export function parsePath(d: string): Seg[] {
  const s = d.trim();
  if (!s) throw new ToolError("Paste a path's d attribute, like M10 10 L50 50.");
  if (s.length > 500_000) throw new ToolError("The path is over 500,000 characters.");
  let i = 0;
  const ws = () => {
    while (i < s.length && /[\s,]/.test(s[i]!)) i++;
  };
  const number = (flag: boolean) => {
    ws();
    if (flag) {
      const f = s[i];
      if (f !== "0" && f !== "1") throw new ToolError(`An arc flag must be 0 or 1 (at character ${i + 1}).`);
      i++;
      return +f;
    }
    const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i, i + 64));
    if (!m) throw new ToolError(`Expected a number at character ${i + 1}: “${s.slice(i, i + 12)}”.`);
    i += m[0].length;
    return Number(m[0]);
  };
  const out: Seg[] = [];
  let [cx, cy, sx0, sy0] = [0, 0, 0, 0];
  let cmd = "";
  while (true) {
    ws();
    if (i >= s.length) break;
    if (/[a-z]/i.test(s[i]!)) {
      cmd = s[i++]!;
      if (!Object.hasOwn(COUNT, cmd.toUpperCase())) throw new ToolError(`“${cmd}” isn't a path command.`);
    } else if (!cmd) throw new ToolError("A path starts with M (move to).");
    else if (cmd === "z" || cmd === "Z") throw new ToolError(`Numbers after Z at character ${i + 1}.`);
    if (!out.length && cmd.toUpperCase() !== "M") throw new ToolError("A path starts with M (move to).");
    const up = cmd.toUpperCase();
    const rel = cmd !== up;
    const v = Array.from({ length: COUNT[up]! }, (_, k) => number(up === "A" && (k === 3 || k === 4)));
    if (rel) {
      if (up === "H") v[0]! += cx;
      else if (up === "V") v[0]! += cy;
      else if (up === "A") [v[5], v[6]] = [v[5]! + cx, v[6]! + cy];
      else for (let k = 0; k < v.length; k += 2) [v[k], v[k + 1]] = [v[k]! + cx, v[k + 1]! + cy];
    }
    out.push({ c: up, v });
    if (up === "Z") [cx, cy] = [sx0, sy0];
    else if (up === "H") cx = v[0]!;
    else if (up === "V") cy = v[0]!;
    else [cx, cy] = [v.at(-2)!, v.at(-1)!];
    if (up === "M") {
      [sx0, sy0] = [cx, cy];
      cmd = rel ? "l" : "L"; // more pairs after a move are lines
    }
    if (out.length > 200_000) throw new ToolError("The path has over 200,000 segments.");
  }
  return out;
}

/** Moves then scales every point; arcs keep their shape (radii scale, a mirror flips the sweep). */
export function transform(segs: Seg[], sx: number, sy: number, dx: number, dy: number): Seg[] {
  return segs.map(({ c, v }) => {
    if (c === "H") return { c, v: [v[0]! * sx + dx] };
    if (c === "V") return { c, v: [v[0]! * sy + dy] };
    if (c === "A")
      return {
        c,
        v: [
          v[0]! * Math.abs(sx),
          v[1]! * Math.abs(sy),
          v[2]!,
          v[3]!,
          sx * sy < 0 ? 1 - v[4]! : v[4]!,
          v[5]! * sx + dx,
          v[6]! * sy + dy,
        ],
      };
    return { c, v: v.map((n, k) => (k % 2 ? n * sy + dy : n * sx + dx)) };
  });
}

const fmt = (n: number, dec: number) => {
  const r = Number(n.toFixed(dec));
  return Object.is(r, -0) ? "0" : String(r);
};

/** Path data, absolute or relative, numbers rounded to `dec` places. */
export function writePath(segs: Seg[], relative: boolean, dec: number) {
  let [cx, cy, sx0, sy0] = [0, 0, 0, 0];
  return segs
    .map(({ c, v }, idx) => {
      let w = v;
      if (relative && idx > 0) {
        if (c === "H") w = [v[0]! - cx];
        else if (c === "V") w = [v[0]! - cy];
        else if (c === "A") w = [...v.slice(0, 5), v[5]! - cx, v[6]! - cy];
        else w = v.map((n, k) => n - (k % 2 ? cy : cx));
      }
      if (c === "Z") [cx, cy] = [sx0, sy0];
      else if (c === "H") cx = v[0]!;
      else if (c === "V") cy = v[0]!;
      else [cx, cy] = [v.at(-2)!, v.at(-1)!];
      if (c === "M") [sx0, sy0] = [cx, cy];
      const name = relative && idx > 0 ? c.toLowerCase() : c;
      return name + w.map((n, k) => (c === "A" && (k === 3 || k === 4) ? String(n) : fmt(n, dec))).join(" ");
    })
    .join(" ");
}

/** The box around every point and control point (curves lie inside it). */
export function bounds(segs: Seg[]) {
  const xs: number[] = [];
  const ys: number[] = [];
  let [cx, cy] = [0, 0];
  for (const { c, v } of segs) {
    if (c === "Z") continue;
    if (c === "H") cx = v[0]!;
    else if (c === "V") cy = v[0]!;
    else if (c === "A") [cx, cy] = [v[5]!, v[6]!];
    else {
      for (let k = 0; k < v.length; k += 2) {
        xs.push(v[k]!);
        ys.push(v[k + 1]!);
      }
      [cx, cy] = [v.at(-2)!, v.at(-1)!];
      continue;
    }
    xs.push(cx);
    ys.push(cy);
  }
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

const finite = (v: unknown, or: number) => (Number.isFinite(Number(v)) ? Number(v) : or);

function edit(d: string, o: Opt) {
  const dec = Math.max(0, Math.min(6, Math.round(finite(o.decimals, 2))));
  let segs = parsePath(d);
  if (o.op === "move") segs = transform(segs, 1, 1, finite(o.dx, 0), finite(o.dy, 0));
  if (o.op === "scale") {
    const [sx, sy] = [finite(o.sx, 1), finite(o.sy, 1)];
    if (!sx || !sy) throw new ToolError("A scale of 0 flattens the path; use another number.");
    segs = transform(segs, sx, sy, 0, 0);
  }
  if (o.op === "fit") {
    const b = bounds(segs);
    const k = 24 / Math.max(b.w, b.h, 1e-9);
    segs = transform(transform(segs, 1, 1, -b.x, -b.y), k, k, 0, 0);
  }
  return { segs, out: writePath(segs, o.op === "rel", dec) };
}

const def: ToolDef<string, string, Opt> = {
  id: "svg-path-editor",
  name: "SVG Path Editor",
  category: "Design",
  template: "text",
  keywords: [
    "svg path",
    "path d attribute",
    "svg path editor",
    "absolute to relative path",
    "scale svg path",
    "translate svg path",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Paste an SVG path's d attribute to see it drawn, then rewrite it: all absolute or all relative commands, moved, scaled or mirrored, fitted into a 24 × 24 icon box, with numbers rounded to the places you choose.",
  options: {
    defaults: { op: "abs", dx: 0, dy: 0, sx: 1, sy: 1, decimals: 2 },
    fields: [
      {
        key: "op",
        label: "Do",
        type: "chips",
        choices: [
          ["abs", "Absolute"],
          ["rel", "Relative"],
          ["move", "Move"],
          ["scale", "Scale or mirror"],
          ["fit", "Fit in 24 × 24"],
        ],
      },
      { key: "dx", label: "Move right by", type: "number", step: 1, when: (o) => o.op === "move" },
      { key: "dy", label: "Move down by", type: "number", step: 1, when: (o) => o.op === "move" },
      { key: "sx", label: "Scale across (−1 mirrors)", type: "number", step: 0.1, when: (o) => o.op === "scale" },
      { key: "sy", label: "Scale down (−1 flips)", type: "number", step: 0.1, when: (o) => o.op === "scale" },
      { key: "decimals", label: "Decimal places", type: "slider", min: 0, max: 6, step: 1 },
    ],
  },
  async run(d, o) {
    return edit(d, o).out;
  },
  preview: (out) => {
    const b = bounds(parsePath(out));
    const pad = Math.max(b.w, b.h, 1) * 0.08;
    const sw = Math.max(b.w, b.h, 1) / 150;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x - pad} ${b.y - pad} ${b.w + 2 * pad} ${b.h + 2 * pad}" width="320" height="${Math.round((320 * (b.h + 2 * pad)) / (b.w + 2 * pad)) || 320}"><path d="${out}" fill="#4a6f96" fill-opacity="0.18" stroke="#2b2838" stroke-width="${sw}"/></svg>`;
    return [
      {
        src: svgSrc(svg),
        label: `About ${fmt(b.w, 2)} × ${fmt(b.h, 2)}`,
        style: { minHeight: "160px", maxHeight: "50vh", padding: "12px", ...CHECKER },
      },
    ];
  },
  examples: [
    { name: "relative to absolute", input: "m10 10 l20 0 v20 h-20 z", expect: (r) => r === "M10 10 L30 10 V30 H10 Z" },
    {
      name: "to relative",
      input: "M10 10 L30 10 L30 30 Z",
      opts: { op: "rel" },
      expect: (r) => r === "M10 10 l20 0 l0 20 z",
    },
    {
      name: "edge: arc flags run together, mirrored",
      input: "M0 0 a5 5 0 0110 0",
      opts: { op: "scale", sx: -1 },
      expect: (r) => r === "M0 0 A5 5 0 0 0 -10 0",
    },
    { name: "edge: fit in 24", input: "M100 100 L148 148", opts: { op: "fit" }, expect: (r) => r === "M0 0 L24 24" },
    { name: "invalid: starts with a line", input: "L10 10", error: "starts with M" },
  ],
};
export default def;
