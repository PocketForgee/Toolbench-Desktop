// Charts as standalone SVG (shown with <img>, saved or copied as SVG): bar, line, area, pie, donut, scatter.
// One accent for a single series; a short muted palette for several. Grid lines are faint, labels are ink.
import { ToolError } from "../../core/types";
import { esc } from "./doc";

export type ChartType = "bar" | "hbar" | "line" | "area" | "pie" | "donut" | "scatter";
export interface Series {
  name: string;
  values: number[];
}
export interface ChartSpec {
  type: ChartType;
  labels: string[];
  series: Series[];
  title?: string;
  width?: number;
  height?: number;
}

const INK = "#2B2838";
const MUTED = "#6E6878";
const GRID = "#2B28381A";
export const PALETTE = ["#4A6F96", "#C8873A", "#5E8C61", "#9B5D73", "#3F8F9A", "#8C7A4A", "#6E6878", "#B5534F"];
const FONT = "font-family='Inter, system-ui, sans-serif'";

/** Round axis steps: 1, 2, 2.5 or 5 × 10^n, about five of them. */
export function ticks(min: number, max: number, want = 5): number[] {
  if (min === max) [min, max] = min === 0 ? [0, 1] : [Math.min(0, min), Math.max(0, max)];
  const raw = (max - min) / want;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 1e-9; v += step) out.push(+v.toFixed(10));
  if (out.at(-1)! < max) out.push(+(out.at(-1)! + step).toFixed(10));
  return out;
}

const short = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e9) return `${+(n / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${+(n / 1e3).toFixed(1)}k`;
  return String(+n.toFixed(2));
};
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function chartSvg(spec: ChartSpec): string {
  const { type, labels, series } = spec;
  const W = spec.width ?? 720;
  const H = spec.height ?? 440;
  if (!labels.length || !series.length) throw new ToolError("There's no data to chart.");
  if (labels.length > 2000) throw new ToolError("That's over 2,000 points; filter or group the data first.");
  for (const s of series)
    if (s.values.some((v) => !Number.isFinite(v))) throw new ToolError(`"${s.name}" has values that aren't numbers.`);
  const color = (i: number) => PALETTE[i % PALETTE.length]!;
  const top = spec.title ? 48 : 20;
  const legend = series.length > 1 || type === "pie" || type === "donut";
  const parts: string[] = [];
  parts.push(`<rect width="${W}" height="${H}" fill="#FFFFFF"/>`);
  if (spec.title)
    parts.push(`<text x="24" y="32" font-size="18" font-weight="600" fill="${INK}">${esc(cut(spec.title, 70))}</text>`);

  if (type === "pie" || type === "donut") {
    const vals = series[0]!.values;
    if (vals.some((v) => v < 0)) throw new ToolError("A pie can't show negative values; use a bar chart.");
    const total = vals.reduce((a, b) => a + b, 0);
    if (!total) throw new ToolError("All the values are zero.");
    const r = Math.min(W * 0.55, H - top - 24) / 2;
    const cx = 24 + r;
    const cy = top + (H - top) / 2 - 4;
    let a = -Math.PI / 2;
    vals.forEach((v, i) => {
      const da = (v / total) * Math.PI * 2;
      const big = da > Math.PI ? 1 : 0;
      const p = (t: number, rr: number) =>
        `${(cx + rr * Math.cos(t)).toFixed(2)},${(cy + rr * Math.sin(t)).toFixed(2)}`;
      const d =
        da >= Math.PI * 2 - 1e-9
          ? `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`
          : `M${cx},${cy}L${p(a, r)}A${r},${r} 0 ${big} 1 ${p(a + da, r)}Z`;
      parts.push(`<path d="${d}" fill="${color(i)}" stroke="#FFFFFF" stroke-width="2"/>`);
      a += da;
    });
    if (type === "donut") parts.push(`<circle cx="${cx}" cy="${cy}" r="${(r * 0.55).toFixed(1)}" fill="#FFFFFF"/>`);
    const lx = cx + r + 32;
    labels.slice(0, 14).forEach((l, i) => {
      const y = top + 10 + i * 24;
      parts.push(
        `<rect x="${lx}" y="${y}" width="12" height="12" rx="2" fill="${color(i)}"/><text x="${lx + 20}" y="${y + 11}" font-size="13" fill="${INK}">${esc(cut(l, 24))} · ${((vals[i]! / total) * 100).toFixed(1)}%</text>`,
      );
    });
    return wrap(W, H, parts);
  }

  const all = series.flatMap((s) => s.values);
  const lo = type === "scatter" ? Math.min(...all) : Math.min(0, ...all);
  const hi = Math.max(type === "scatter" ? -Infinity : 0, ...all);
  const t = ticks(lo, hi);
  const vMin = t[0]!;
  const vMax = t.at(-1)!;
  const horizontal = type === "hbar";
  const longest = Math.max(...labels.map((l) => Math.min(l.length, 18)));
  const left = horizontal ? 16 + longest * 7 : 16 + Math.max(...t.map((v) => short(v).length)) * 8;
  const bottom = horizontal ? 36 : labels.length > 8 ? 70 : 40;
  const right = 20;
  const legendH = legend ? 28 : 0;
  const x0 = left;
  const x1 = W - right;
  const y0 = H - bottom - legendH;
  const y1 = top;
  const scale = (v: number) => (v - vMin) / (vMax - vMin || 1);

  // Grid and value axis.
  for (const v of t) {
    if (horizontal) {
      const x = x0 + scale(v) * (x1 - x0);
      parts.push(
        `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y0}" stroke="${GRID}"/><text x="${x}" y="${y0 + 18}" font-size="12" fill="${MUTED}" text-anchor="middle">${short(v)}</text>`,
      );
    } else {
      const y = y0 - scale(v) * (y0 - y1);
      parts.push(
        `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${GRID}"/><text x="${x0 - 8}" y="${y + 4}" font-size="12" fill="${MUTED}" text-anchor="end">${short(v)}</text>`,
      );
    }
  }
  const n = labels.length;
  const every = Math.ceil(n / (horizontal ? 40 : 24));
  if (type === "bar" || type === "hbar") {
    const band = (horizontal ? y0 - y1 : x1 - x0) / n;
    const inner = band * 0.72;
    const bw = inner / series.length;
    const zero = scale(Math.max(vMin, Math.min(0, vMax)));
    series.forEach((s, si) =>
      s.values.forEach((v, i) => {
        const a = scale(v);
        if (horizontal) {
          const y = y1 + i * band + (band - inner) / 2 + si * bw;
          const xa = x0 + Math.min(a, zero) * (x1 - x0);
          parts.push(
            `<rect x="${xa.toFixed(1)}" y="${y.toFixed(1)}" width="${(Math.abs(a - zero) * (x1 - x0)).toFixed(1)}" height="${Math.max(1, bw - 1).toFixed(1)}" rx="2" fill="${color(si)}"/>`,
          );
        } else {
          const x = x0 + i * band + (band - inner) / 2 + si * bw;
          const ya = y0 - Math.max(a, zero) * (y0 - y1);
          parts.push(
            `<rect x="${x.toFixed(1)}" y="${ya.toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${(Math.abs(a - zero) * (y0 - y1)).toFixed(1)}" rx="2" fill="${color(si)}"/>`,
          );
        }
      }),
    );
    labels.forEach((l, i) => {
      if (i % every) return;
      if (horizontal)
        parts.push(
          `<text x="${x0 - 8}" y="${(y1 + (i + 0.5) * band + 4).toFixed(1)}" font-size="12" fill="${INK}" text-anchor="end">${esc(cut(l, 18))}</text>`,
        );
      else parts.push(axisLabel(x0 + (i + 0.5) * band, y0, l, n > 8));
    });
  } else {
    const xAt = (i: number) => (n === 1 ? (x0 + x1) / 2 : x0 + (i / (n - 1)) * (x1 - x0));
    series.forEach((s, si) => {
      const pts = s.values.map((v, i) => [xAt(i), y0 - scale(v) * (y0 - y1)] as const);
      if (type === "scatter") {
        for (const [x, y] of pts)
          parts.push(
            `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${color(si)}" fill-opacity="0.8"/>`,
          );
        return;
      }
      const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
      if (type === "area") {
        const base = y0 - scale(Math.max(vMin, 0)) * (y0 - y1);
        parts.push(
          `<path d="${d}L${pts.at(-1)![0].toFixed(1)},${base}L${pts[0]![0].toFixed(1)},${base}Z" fill="${color(si)}" fill-opacity="0.18"/>`,
        );
      }
      parts.push(
        `<path d="${d}" fill="none" stroke="${color(si)}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`,
      );
      if (n <= 40)
        for (const [x, y] of pts)
          parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${color(si)}"/>`);
    });
    labels.forEach((l, i) => {
      if (i % every) return;
      parts.push(axisLabel(xAt(i), y0, l, n > 8));
    });
  }
  parts.push(`<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="${MUTED}"/>`);
  if (legend) {
    let lx = x0;
    const ly = H - 18;
    series.forEach((s, i) => {
      parts.push(
        `<rect x="${lx}" y="${ly - 10}" width="12" height="12" rx="2" fill="${color(i)}"/><text x="${lx + 18}" y="${ly}" font-size="13" fill="${INK}">${esc(cut(s.name, 20))}</text>`,
      );
      lx += 34 + Math.min(20, s.name.length) * 7.5;
    });
  }
  return wrap(W, H, parts);
}

function axisLabel(x: number, y0: number, l: string, tilt: boolean) {
  return tilt
    ? `<text x="${x.toFixed(1)}" y="${y0 + 14}" font-size="12" fill="${INK}" text-anchor="end" transform="rotate(-40 ${x.toFixed(1)} ${y0 + 14})">${esc(cut(l, 14))}</text>`
    : `<text x="${x.toFixed(1)}" y="${y0 + 20}" font-size="12" fill="${INK}" text-anchor="middle">${esc(cut(l, 14))}</text>`;
}

const wrap = (W: number, H: number, parts: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" ${FONT}>${parts.join("")}</svg>`;
