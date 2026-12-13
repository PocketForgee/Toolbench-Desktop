// Whiteboard / Sketchpad: strokes, shapes and text in world units, drawn as SVG for the screen and for export.
import { esc, FONT, svgDoc } from "./svg";

export type Tool = "pen" | "marker" | "line" | "arrow" | "rect" | "ellipse" | "text" | "eraser" | "hand";
export type Ink =
  | { t: "pen"; c: string; w: number; hl?: boolean; p: number[] }
  | { t: "line" | "arrow" | "rect" | "ellipse"; c: string; w: number; x1: number; y1: number; x2: number; y2: number }
  | { t: "text"; c: string; s: number; x: number; y: number; text: string };
export type BoardDoc = { title: string; bg: "plain" | "grid" | "dots"; items: Ink[] };

export const MAX_ITEMS = 5000;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Adds a point to a stroke unless it's within half a unit of the last one. */
export function addPoint(p: number[], x: number, y: number) {
  const n = p.length;
  if (n >= 2 && Math.abs(p[n - 2]! - x) < 0.5 && Math.abs(p[n - 1]! - y) < 0.5) return p;
  return [...p, r1(x), r1(y)];
}

/** A smooth path through the points: quadratic curves between midpoints. */
export function strokePath(p: number[]) {
  if (p.length < 2) return "";
  if (p.length <= 4) return `M${p[0]} ${p[1]}L${p[p.length - 2]} ${p[p.length - 1]}`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) {
    const mx = (p[i]! + p[i + 2]!) / 2;
    const my = (p[i + 1]! + p[i + 3]!) / 2;
    d += `Q${p[i]} ${p[i + 1]} ${r1(mx)} ${r1(my)}`;
  }
  return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`;
}

function inkSvg(it: Ink) {
  if (it.t === "pen")
    return `<path d="${strokePath(it.p)}" fill="none" stroke="${it.c}" stroke-width="${it.w}" stroke-linecap="round" stroke-linejoin="round"${it.hl ? ' opacity="0.35"' : ""}/>`;
  if (it.t === "text")
    return it.text
      .split("\n")
      .map(
        (l, i) => `<text x="${it.x}" y="${it.y + i * it.s * 1.25}" font-size="${it.s}" fill="${it.c}">${esc(l)}</text>`,
      )
      .join("");
  const s = `fill="none" stroke="${it.c}" stroke-width="${it.w}" stroke-linecap="round" stroke-linejoin="round"`;
  const [x, y, w, h] = [
    Math.min(it.x1, it.x2),
    Math.min(it.y1, it.y2),
    Math.abs(it.x2 - it.x1),
    Math.abs(it.y2 - it.y1),
  ];
  if (it.t === "rect") return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" ${s}/>`;
  if (it.t === "ellipse") return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" ${s}/>`;
  let d = `M${it.x1} ${it.y1}L${it.x2} ${it.y2}`;
  if (it.t === "arrow") {
    const a = Math.atan2(it.y2 - it.y1, it.x2 - it.x1);
    const L = 10 + it.w * 2;
    const p = (da: number) => `${r1(it.x2 - L * Math.cos(a + da))} ${r1(it.y2 - L * Math.sin(a + da))}`;
    d += `M${p(0.45)}L${it.x2} ${it.y2}L${p(-0.45)}`;
  }
  return `<path d="${d}" ${s}/>`;
}

export const boardInner = (items: Ink[]) => `<g ${FONT}>${items.map(inkSvg).join("")}</g>`;

/** The box around every item (and a default page when empty). */
export function bounds(items: Ink[]) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const it of items) {
    if (it.t === "pen") {
      for (let i = 0; i < it.p.length; i += 2) {
        xs.push(it.p[i]! - it.w, it.p[i]! + it.w);
        ys.push(it.p[i + 1]! - it.w, it.p[i + 1]! + it.w);
      }
    } else if (it.t === "text") {
      const lines = it.text.split("\n");
      xs.push(it.x, it.x + Math.max(...lines.map((l) => l.length)) * it.s * 0.6);
      ys.push(it.y - it.s, it.y + (lines.length - 1) * it.s * 1.25 + it.s * 0.3);
    } else {
      xs.push(Math.min(it.x1, it.x2) - it.w, Math.max(it.x1, it.x2) + it.w);
      ys.push(Math.min(it.y1, it.y2) - it.w, Math.max(it.y1, it.y2) + it.w);
    }
  }
  if (!xs.length) return { x: 0, y: 0, w: 800, h: 600 };
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}

const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const [dx, dy] = [bx - ax, by - ay];
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

/** Whether the point (an eraser of radius r) touches the item. */
export function hits(it: Ink, x: number, y: number, r: number) {
  if (it.t === "pen") {
    if (it.p.length === 2) return Math.hypot(x - it.p[0]!, y - it.p[1]!) <= r + it.w / 2;
    for (let i = 0; i + 3 < it.p.length; i += 2)
      if (segDist(x, y, it.p[i]!, it.p[i + 1]!, it.p[i + 2]!, it.p[i + 3]!) <= r + it.w / 2) return true;
    return false;
  }
  const b = bounds([it]);
  if (it.t === "text") return x >= b.x - r && x <= b.x + b.w + r && y >= b.y - r && y <= b.y + b.h + r;
  if (it.t === "line" || it.t === "arrow") return segDist(x, y, it.x1, it.y1, it.x2, it.y2) <= r + it.w / 2;
  if (it.t === "ellipse") {
    const [cx, cy, rx, ry] = [b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w / 2 - it.w, 1), Math.max(b.h / 2 - it.w, 1)];
    const k = Math.hypot((x - cx) / rx, (y - cy) / ry);
    return Math.abs(k - 1) * Math.min(rx, ry) <= r + it.w;
  }
  // A rectangle is erased by touching its outline.
  const [x1, y1, x2, y2] = [
    Math.min(it.x1, it.x2),
    Math.min(it.y1, it.y2),
    Math.max(it.x1, it.x2),
    Math.max(it.y1, it.y2),
  ];
  const near = r + it.w / 2;
  return (
    segDist(x, y, x1, y1, x2, y1) <= near ||
    segDist(x, y, x2, y1, x2, y2) <= near ||
    segDist(x, y, x2, y2, x1, y2) <= near ||
    segDist(x, y, x1, y2, x1, y1) <= near
  );
}

export const boardSvg = (d: BoardDoc) => svgDoc(bounds(d.items), boardInner(d.items));
