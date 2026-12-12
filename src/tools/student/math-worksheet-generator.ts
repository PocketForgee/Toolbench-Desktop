import { ToolError, type ToolDef } from "../../core/types";
import { num as need } from "../_lib/calc";

type Opt = {
  op: string;
  max: number;
  count: number;
  cols: number;
  negatives: boolean;
  answers: boolean;
  seed: string;
  title: string;
};
type P = { a: number; b: number; sym: string; ans: number };

/** mulberry32 seeded from a string: the same seed always gives the same sheet. */
function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function problems(o: Pick<Opt, "op" | "max" | "count" | "negatives" | "seed">): P[] {
  const r = rng(String(o.seed ?? ""));
  const n = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const ops = o.op === "mixed" ? ["add", "sub", "mul", "div"] : [o.op];
  return Array.from({ length: o.count }, () => {
    const op = ops[Math.floor(r() * ops.length)]!;
    if (op === "add") {
      const [a, b] = [n(0, o.max), n(0, o.max)];
      return { a, b, sym: "+", ans: a + b };
    }
    if (op === "sub") {
      let [a, b] = [n(0, o.max), n(0, o.max)];
      if (!o.negatives && b > a) [a, b] = [b, a];
      return { a, b, sym: "−", ans: a - b };
    }
    const small = Math.min(12, Math.max(2, o.max));
    if (op === "mul") {
      const [a, b] = [n(2, Math.max(2, o.max)), n(2, small)];
      return { a, b, sym: "×", ans: a * b };
    }
    const b = n(2, small);
    const ans = n(1, Math.max(1, Math.floor(o.max / b)));
    return { a: b * ans, b, sym: "÷", ans };
  });
}

const W = 794; // A4 at 96 px per inch
const H = 1123;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const num = (x: number) => (x < 0 ? `−${-x}` : String(x));

function page(title: string, list: P[], cols: number, key: boolean, y0: number) {
  const rows = Math.ceil(list.length / cols);
  const top = y0 + 190;
  const rowH = Math.min(72, (H - 190 - 64) / rows);
  const fs = Math.round(Math.max(14, Math.min(26, rowH * 0.5)));
  const colW = (W - 112) / cols;
  const cells = list
    .map((p, i) => {
      const x = 56 + (i % cols) * colW;
      const y = top + Math.floor(i / cols) * rowH + fs;
      const blank = key ? `<tspan fill="#2f6fb3" font-weight="600">${num(p.ans)}</tspan>` : "______";
      return `<text x="${x}" y="${y}" font-size="${fs}"><tspan fill="#777" font-size="${Math.round(fs * 0.7)}">${i + 1}.</tspan>  ${num(p.a)} ${p.sym} ${num(p.b)} = ${blank}</text>`;
    })
    .join("");
  return (
    `<rect y="${y0}" width="${W}" height="${H}" fill="#fff"/>` +
    `<text x="56" y="${y0 + 84}" font-size="30" font-weight="600">${esc(title)}${key ? " · answers" : ""}</text>` +
    (key
      ? ""
      : `<text x="56" y="${y0 + 132}" font-size="17">Name ________________________</text><text x="${W - 56}" y="${y0 + 132}" font-size="17" text-anchor="end">Date ____________  Score ____ / ${list.length}</text>`) +
    `<line x1="56" y1="${y0 + 154}" x2="${W - 56}" y2="${y0 + 154}" stroke="#bbb"/>` +
    cells
  );
}

// Checks: the same seed gives the same sheet; division always comes out whole; subtraction stays positive unless
// negatives are on; the answer key is a second page.
const def: ToolDef<null, string, Opt> = {
  id: "math-worksheet-generator",
  name: "Math Worksheet Generator",
  category: "Student",
  template: "generator",
  image: { name: "worksheet", scale: 2 },
  keywords: [
    "math worksheet generator",
    "arithmetic worksheet",
    "printable maths sheet",
    "addition worksheet",
    "division practice sheet",
    "multiplication worksheet",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Printable A4 arithmetic sheets: addition, subtraction, multiplication, division or a mix, up to 60 problems, with an answer key page. Division always comes out whole. Change the seed for a new sheet; the same seed gives the same one.",
  options: {
    defaults: {
      op: "mixed",
      max: 50,
      count: 30,
      cols: 3,
      negatives: false,
      answers: true,
      seed: "1",
      title: "Arithmetic practice",
    },
    fields: [
      {
        key: "op",
        label: "Problems",
        type: "select",
        choices: [
          ["add", "Addition"],
          ["sub", "Subtraction"],
          ["mul", "Multiplication"],
          ["div", "Division"],
          ["mixed", "Mixed"],
        ],
      },
      { key: "max", label: "Largest number", type: "number", min: 2, max: 100000, step: 1 },
      { key: "count", label: "How many", type: "number", min: 1, max: 60, step: 1 },
      {
        key: "cols",
        label: "Columns",
        type: "segmented",
        choices: [
          [2, "2"],
          [3, "3"],
          [4, "4"],
        ],
      },
      {
        key: "negatives",
        label: "Allow negative answers",
        type: "toggle",
        when: (o) => o.op === "sub" || o.op === "mixed",
      },
      { key: "answers", label: "Add an answer key page", type: "toggle" },
      { key: "title", label: "Title", type: "text" },
      { key: "seed", label: "Seed (change for a new sheet)", type: "text" },
    ],
  },
  async run(_, o) {
    if (!["add", "sub", "mul", "div", "mixed"].includes(o.op)) throw new ToolError("Pick the kind of problems.");
    const max = Math.round(need(o.max, "The largest number", 2, 100000));
    const count = Math.round(need(o.count, "How many", 1, 60));
    const cols = Math.round(need(o.cols, "Columns", 2, 4));
    const list = problems({ op: o.op, max, count, negatives: !!o.negatives, seed: String(o.seed ?? "") });
    const title = String(o.title ?? "").slice(0, 60) || "Worksheet";
    const pages = o.answers ? 2 : 1;
    const h = H * pages + (pages - 1) * 24;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" font-family="Nunito, 'Segoe UI', Arial, sans-serif" fill="#222">` +
      `<rect width="100%" height="100%" fill="#ddd"/>` +
      page(title, list, cols, false, 0) +
      (o.answers ? page(title, list, cols, true, H + 24) : "") +
      `</svg>`
    );
  },
  examples: [
    {
      name: "mixed sheet with answers",
      input: null,
      expect: (s) =>
        (s.match(/ = ______/g) ?? []).length === 30 &&
        s.includes("Arithmetic practice · answers") &&
        s.includes('height="2270"'),
    },
    {
      name: "division comes out whole",
      input: null,
      opts: { op: "div", max: 144, count: 60, answers: false },
      expect: (s) =>
        [...s.matchAll(/(\d+) ÷ (\d+) = /g)].length === 60 &&
        [...s.matchAll(/(\d+) ÷ (\d+) = /g)].every((m) => +m[1]! % +m[2]! === 0),
    },
    {
      name: "same seed, same sheet",
      input: null,
      opts: { seed: "abc", answers: false },
      expect: (s) => s.includes(">1.</tspan>  12 ÷ 6 = ______</text>"),
    },
    {
      name: "edge: subtraction never negative by default",
      input: null,
      opts: { op: "sub", count: 60, answers: false },
      expect: (s) =>
        !/= −\d/.test(s.replace(/<[^>]+>/g, "")) && [...s.matchAll(/(\d+) − (\d+) = /g)].every((m) => +m[1]! >= +m[2]!),
    },
    { name: "invalid: too many", input: null, opts: { count: 500 }, error: "How many must be from 1 to 60" },
  ],
};
export default def;
