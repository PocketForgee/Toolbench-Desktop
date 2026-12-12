import { ToolError, type ToolDef } from "../../core/types";
import { parse, unknowns } from "../_lib/algebra";
import { num } from "../_lib/calc";
import { mathjs, run } from "../_lib/mathx";

type Opt = { fns: string; xmin: number; xmax: number; fit: boolean; ymin: number; ymax: number };

const COLORS = ["#2f6fb3", "#d9534f", "#3a9a5b", "#c9821b", "#7c5cbf", "#1d9aa8"];
const [W, H, L, R, T, B] = [720, 520, 56, 24, 24, 48];
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Round numbers for grid lines: steps of 1, 2 or 5 × 10^k, about eight across. */
export function ticks(lo: number, hi: number, want = 8) {
  const raw = (hi - lo) / want;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step)
    out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return { out, step };
}
const label = (v: number, step: number) =>
  String(+v.toFixed(Math.max(0, -Math.floor(Math.log10(step)) + 1))).replace("-", "−");

// 800 samples per curve; a curve is broken where it isn't a real number or jumps more than the plot's height between
// samples (asymptotes like tan x or 1/x). Auto-fit drops the top and bottom 2% of values so spikes don't flatten it.
const def: ToolDef<null, string, Opt> = {
  id: "graphing-calculator",
  name: "Graphing Calculator",
  category: "Math",
  template: "generator",
  image: { name: "graph", scale: 2 },
  keywords: ["graphing calculator", "plot function", "graph y=", "function plotter", "draw graph", "curve sketch"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Plot up to six functions of x on one grid, like sin(x), x^2/4 - 1 or 1/x, with the y range fitted automatically or set by hand. Save the graph as PNG or SVG.",
  options: {
    defaults: { fns: "sin(x)\nx^2/4 - 1", xmin: -6.5, xmax: 6.5, fit: true, ymin: -5, ymax: 5 },
    fields: [
      { key: "fns", label: "Functions of x, one per line", type: "text", multiline: true, placeholder: "y = x^2" },
      { key: "xmin", label: "x from", type: "number", min: -1e6, max: 1e6 },
      { key: "xmax", label: "x to", type: "number", min: -1e6, max: 1e6 },
      { key: "fit", label: "Fit y automatically", type: "toggle" },
      { key: "ymin", label: "y from", type: "number", min: -1e9, max: 1e9, when: (o) => !o.fit },
      { key: "ymax", label: "y to", type: "number", min: -1e9, max: 1e9, when: (o) => !o.fit },
    ],
  },
  async run(_, o) {
    const lines = String(o.fns ?? "")
      .split("\n")
      .map((l) => l.trim().replace(/^(y|f\s*\(\s*x\s*\))\s*=\s*/i, ""))
      .filter(Boolean);
    if (!lines.length) throw new ToolError("Type a function of x, like sin(x).");
    if (lines.length > 6) throw new ToolError("Up to 6 functions at once.");
    const x0 = num(o.xmin, "x from", -1e6, 1e6);
    const x1 = num(o.xmax, "x to", -1e6, 1e6);
    if (x1 - x0 < 1e-9) throw new ToolError("“x to” must be more than “x from”.");
    const m = mathjs();
    const fns = lines.map((l, i) => {
      if (l.length > 200) throw new ToolError(`Function ${i + 1} is too long.`);
      const node = parse(m, l);
      const other = unknowns(node).filter((n) => n !== "x");
      if (other.length) throw new ToolError(`Function ${i + 1} uses ${other.join(", ")}: only x can vary.`);
      const code = run(() => node.compile());
      return (x: number) => {
        try {
          const y = code.evaluate({ x }) as unknown;
          return typeof y === "number" && Number.isFinite(y) ? y : NaN;
        } catch {
          return NaN;
        }
      };
    });
    const N = 800;
    const xs = Array.from({ length: N + 1 }, (_, i) => x0 + ((x1 - x0) * i) / N);
    const ys = fns.map((f) => xs.map(f));
    let y0: number;
    let y1: number;
    if (o.fit) {
      const all = ys
        .flat()
        .filter(Number.isFinite)
        .sort((a, b) => a - b);
      if (!all.length) throw new ToolError("None of the functions has a real value in that range.");
      const lo = all[Math.floor(all.length * 0.02)]!;
      const hi = all[Math.ceil(all.length * 0.98) - 1]!;
      const pad = (hi - lo) * 0.1 || Math.max(1, Math.abs(lo) * 0.1);
      [y0, y1] = [lo - pad, hi + pad];
    } else {
      y0 = num(o.ymin, "y from", -1e9, 1e9);
      y1 = num(o.ymax, "y to", -1e9, 1e9);
      if (y1 - y0 < 1e-12) throw new ToolError("“y to” must be more than “y from”.");
    }
    const pw = W - L - R;
    const ph = H - T - B;
    const px = (x: number) => L + ((x - x0) / (x1 - x0)) * pw;
    const py = (y: number) => T + ((y1 - y) / (y1 - y0)) * ph;
    const gx = ticks(x0, x1);
    const gy = ticks(y0, y1, 7);
    const grid =
      gx.out.map((v) => `<line x1="${px(v).toFixed(1)}" x2="${px(v).toFixed(1)}" y1="${T}" y2="${T + ph}"/>`).join("") +
      gy.out.map((v) => `<line x1="${L}" x2="${L + pw}" y1="${py(v).toFixed(1)}" y2="${py(v).toFixed(1)}"/>`).join("");
    const labels =
      gx.out
        .map((v) => `<text x="${px(v).toFixed(1)}" y="${T + ph + 18}" text-anchor="middle">${label(v, gx.step)}</text>`)
        .join("") +
      gy.out
        .map((v) => `<text x="${L - 6}" y="${(py(v) + 4).toFixed(1)}" text-anchor="end">${label(v, gy.step)}</text>`)
        .join("");
    const axes =
      (x0 <= 0 && x1 >= 0 ? `<line x1="${px(0).toFixed(1)}" x2="${px(0).toFixed(1)}" y1="${T}" y2="${T + ph}"/>` : "") +
      (y0 <= 0 && y1 >= 0 ? `<line x1="${L}" x2="${L + pw}" y1="${py(0).toFixed(1)}" y2="${py(0).toFixed(1)}"/>` : "");
    const curves = ys
      .map((col, k) => {
        let d = "";
        let pen = false;
        col.forEach((y, i) => {
          if (!Number.isFinite(y)) return void (pen = false);
          const [X, Y] = [px(xs[i]!), py(y)];
          const prev = col[i - 1];
          if (pen && prev !== undefined && Number.isFinite(prev) && Math.abs(Y - py(prev)) > ph) pen = false;
          const Yc = Math.max(T - ph, Math.min(T + 2 * ph, Y));
          d += `${pen ? "L" : "M"}${X.toFixed(1)} ${Yc.toFixed(1)}`;
          pen = true;
        });
        return d ? `<path d="${d}" fill="none" stroke="${COLORS[k]}" stroke-width="2.5" stroke-linejoin="round"/>` : "";
      })
      .join("");
    const legend = lines
      .map(
        (l, k) =>
          `<g transform="translate(${L + 12} ${T + 18 + k * 20})"><line x2="18" y1="-4" y2="-4" stroke="${COLORS[k]}" stroke-width="3"/><text x="24">y = ${esc(l)}</text></g>`,
      )
      .join("");
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Nunito, 'Segoe UI', sans-serif" font-size="12" fill="#444">` +
      `<defs><clipPath id="plot"><rect x="${L}" y="${T}" width="${pw}" height="${ph}"/></clipPath></defs>` +
      `<rect width="${W}" height="${H}" fill="#fff"/>` +
      `<g stroke="#e8e8ef" stroke-width="1">${grid}</g><g stroke="#9a9aa8" stroke-width="1.2">${axes}</g>${labels}` +
      `<g clip-path="url(#plot)">${curves}</g>` +
      `<rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="none" stroke="#c8c8d2"/>` +
      `<rect x="${L + 4}" y="${T + 4}" width="${Math.min(pw - 8, 40 + Math.max(...lines.map((l) => l.length)) * 7.5)}" height="${lines.length * 20 + 8}" fill="#fff" fill-opacity="0.9" rx="4"/>` +
      `<g font-size="13" fill="#222">${legend}</g></svg>`
    );
  },
  examples: [
    {
      name: "two curves",
      input: null,
      expect: (s) =>
        (s.match(/<path /g) ?? []).length === 2 &&
        s.includes(">y = sin(x)</text>") &&
        s.includes(">y = x^2/4 - 1</text>"),
    },
    {
      name: "an asymptote breaks the curve",
      input: null,
      opts: { fns: "y = 1/x", xmin: -5, xmax: 5 },
      expect: (s) => (/d="([^"]+)"/.exec(s.slice(s.indexOf("<path")))?.[1]?.match(/M/g) ?? []).length >= 2,
    },
    {
      name: "fixed y range",
      input: null,
      opts: { fns: "x", fit: false, ymin: -2, ymax: 2 },
      expect: (s) => s.includes(">−2</text>") && s.includes(">2</text>"),
    },
    {
      name: "edge: square root has no left half",
      input: null,
      opts: { fns: "sqrt(x)", xmin: -4, xmax: 4 },
      expect: (s) => (s.match(/<path /g) ?? []).length === 1,
    },
    { name: "invalid: another letter", input: null, opts: { fns: "a*x" }, error: "only x can vary" },
    { name: "invalid: reversed range", input: null, opts: { xmin: 3, xmax: 1 }, error: "must be more than" },
  ],
};
export default def;
