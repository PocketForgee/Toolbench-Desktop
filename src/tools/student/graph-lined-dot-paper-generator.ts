import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";

type Opt = {
  kind: string;
  size: string;
  spacing: number;
  major: number;
  color: string;
  weight: number;
  margin: number;
  redline: boolean;
};

const SIZES: Record<string, [string, number, number]> = {
  a4: ["A4 (210 × 297 mm)", 210, 297],
  letter: ["Letter (8.5 × 11 in)", 215.9, 279.4],
  a5: ["A5 (148 × 210 mm)", 148, 210],
  a3: ["A3 (297 × 420 mm)", 297, 420],
  legal: ["Legal (8.5 × 14 in)", 215.9, 355.6],
};
const f = (x: number) => +x.toFixed(3);
const colorOk = (c: string) => /^#[0-9a-f]{3,8}$|^[a-z]{3,20}$|^(rgb|hsl|oklch)a?\([\d\s.,%/-]+\)$/i.test(c);

// All lengths are millimetres: the SVG is sized in mm so it prints at true scale. Graph lines and dots sit on a grid
// centred in the printable area, so the leftover margin is equal on both sides.
const def: ToolDef<null, string, Opt> = {
  id: "graph-lined-dot-paper-generator",
  name: "Graph / Lined / Dot Paper Generator",
  category: "Student",
  template: "generator",
  image: { name: "paper", scale: 3 },
  keywords: [
    "graph paper",
    "lined paper",
    "dot grid paper",
    "isometric paper",
    "printable paper",
    "bullet journal dots",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Printable graph, lined, dot-grid and isometric paper at true size on A4, Letter, A5, A3 or Legal, with your spacing in millimetres, heavier lines every few squares and any ink colour. Save as SVG for exact printing.",
  options: {
    defaults: {
      kind: "graph",
      size: "a4",
      spacing: 5,
      major: 5,
      color: "#9db8d9",
      weight: 0.2,
      margin: 10,
      redline: true,
    },
    fields: [
      {
        key: "kind",
        label: "Paper",
        type: "segmented",
        choices: [
          ["graph", "Graph"],
          ["lined", "Lined"],
          ["dot", "Dot grid"],
          ["iso", "Isometric"],
        ],
      },
      { key: "size", label: "Size", type: "select", choices: Object.entries(SIZES).map(([k, v]) => [k, v[0]]) },
      { key: "spacing", label: "Spacing", type: "number", min: 2, max: 30, step: 0.5, unit: "mm" },
      {
        key: "major",
        label: "Heavier line every (0 for none)",
        type: "number",
        min: 0,
        max: 20,
        step: 1,
        when: (o) => o.kind === "graph",
      },
      { key: "redline", label: "Red margin line", type: "toggle", when: (o) => o.kind === "lined" },
      { key: "color", label: "Ink", type: "color" },
      { key: "weight", label: "Line weight", type: "number", min: 0.05, max: 1, step: 0.05, unit: "mm" },
      { key: "margin", label: "Margin", type: "number", min: 0, max: 40, step: 1, unit: "mm" },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(SIZES, o.size)) throw new ToolError("Pick a paper size.");
    if (!["graph", "lined", "dot", "iso"].includes(o.kind)) throw new ToolError("Pick a kind of paper.");
    const [, W, H] = SIZES[o.size]!;
    const s = num(o.spacing, "Spacing", 2, 30);
    const m = num(o.margin, "Margin", 0, 40);
    const w = num(o.weight, "Line weight", 0.05, 1);
    const col = String(o.color ?? "").trim();
    if (!colorOk(col)) throw new ToolError("Write the ink as a colour like #9db8d9 or grey.");
    const [x0, y0, x1, y1] = [m, m, W - m, H - m];
    const out: string[] = [];
    if (o.kind === "graph" || o.kind === "dot") {
      const nx = Math.floor((x1 - x0) / s + 1e-9);
      const ny = Math.floor((y1 - y0) / s + 1e-9);
      const ox = x0 + (x1 - x0 - nx * s) / 2;
      const oy = y0 + (y1 - y0 - ny * s) / 2;
      if (o.kind === "dot") {
        const r = f(Math.max(w, 0.15));
        for (let i = 0; i <= nx; i++)
          for (let j = 0; j <= ny; j++) out.push(`<circle cx="${f(ox + i * s)}" cy="${f(oy + j * s)}" r="${r}"/>`);
        out.unshift(`<g fill="${col}">`);
        out.push("</g>");
      } else {
        const major = Math.round(num(o.major, "Heavier line", 0, 20));
        const line = (x: number, y: number, X: number, Y: number, k: number) =>
          `<line x1="${f(x)}" y1="${f(y)}" x2="${f(X)}" y2="${f(Y)}"${major && k % major === 0 ? ` stroke-width="${f(w * 2.5)}"` : ""}/>`;
        out.push(`<g stroke="${col}" stroke-width="${w}" stroke-linecap="square">`);
        for (let i = 0; i <= nx; i++) out.push(line(ox + i * s, oy, ox + i * s, oy + ny * s, i));
        for (let j = 0; j <= ny; j++) out.push(line(ox, oy + j * s, ox + nx * s, oy + j * s, j));
        out.push("</g>");
      }
    } else if (o.kind === "lined") {
      const top = y0 + Math.max(s, 15);
      out.push(`<g stroke="${col}" stroke-width="${w}">`);
      for (let y = top; y <= y1 + 1e-9; y += s)
        out.push(`<line x1="${f(x0)}" y1="${f(y)}" x2="${f(x1)}" y2="${f(y)}"/>`);
      out.push("</g>");
      if (o.redline)
        out.push(
          `<line x1="${f(x0 + 22)}" y1="0" x2="${f(x0 + 22)}" y2="${H}" stroke="#e08a8a" stroke-width="${f(w * 1.5)}"/>`,
        );
    } else {
      // Isometric: lines at 30°, 90° and 150°, spaced s apart along the vertical, clipped to the printable area.
      const dx = (s * Math.sqrt(3)) / 2;
      const t = Math.tan(Math.PI / 6);
      out.push(
        `<defs><clipPath id="p"><rect x="${x0}" y="${y0}" width="${f(x1 - x0)}" height="${f(y1 - y0)}"/></clipPath></defs>`,
      );
      out.push(`<g stroke="${col}" stroke-width="${w}" clip-path="url(#p)">`);
      for (let x = x0; x <= x1 + 1e-9; x += dx) out.push(`<line x1="${f(x)}" y1="${y0}" x2="${f(x)}" y2="${y1}"/>`);
      const span = (x1 - x0) * t;
      for (let c = y0 - span; c <= y1 + span + 1e-9; c += s) {
        out.push(`<line x1="${x0}" y1="${f(c)}" x2="${x1}" y2="${f(c + span)}"/>`);
        out.push(`<line x1="${x0}" y1="${f(c + span)}" x2="${x1}" y2="${f(c)}"/>`);
      }
      out.push("</g>");
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${out.join("")}</svg>`;
  },
  examples: [
    {
      name: "A4 graph paper, 5 mm",
      input: null,
      // 190 × 277 mm inside the margins: 38 squares across (39 lines), 55 down (56 lines); every 5th heavier
      expect: (s) =>
        s.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm"') &&
        (s.match(/<line /g) ?? []).length === 95 &&
        (s.match(/stroke-width="0.5"/g) ?? []).length === 20,
    },
    {
      name: "dot grid on Letter",
      input: null,
      opts: { kind: "dot", size: "letter" },
      expect: (s) => s.includes('width="215.9mm"') && (s.match(/<circle /g) ?? []).length === 40 * 52,
    },
    {
      name: "lined with a red margin",
      input: null,
      opts: { kind: "lined", spacing: 8 },
      expect: (s) => s.includes('stroke="#e08a8a"') && (s.match(/<line /g) ?? []).length === 34,
    },
    {
      name: "edge: isometric is clipped",
      input: null,
      opts: { kind: "iso" },
      expect: (s) => s.includes('clip-path="url(#p)"'),
    },
    { name: "invalid: spacing too small", input: null, opts: { spacing: 1 }, error: "Spacing must be from 2" },
    { name: "invalid: odd colour", input: null, opts: { color: "url(x)" }, error: "colour" },
  ],
};
export default def;
