// Business documents (invoices, notes, slips, reports) drawn as one A4-ish SVG page, plus the line parsers they share.
import { ToolError, type OptionField } from "../../core/types";
import { d } from "./fin";
import { money, type Dec } from "./money";
import { words } from "./num";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const cut = (s: string, n: number) => (s.length > n ? s.slice(0, Math.max(1, n - 1)) + "…" : s);

export const CUR_FIELD: OptionField = {
  key: "cur",
  label: "Currency",
  type: "segmented",
  choices: [
    ["₹", "₹"],
    ["$", "$"],
    ["£", "£"],
    ["€", "€"],
    ["", "None"],
  ],
};
export const cur = (v: unknown) => (["₹", "$", "£", "€", ""].includes(String(v)) ? String(v) : "");
export const fmt = (c: string) => (v: Dec | number) => {
  const x = d(v as number);
  return `${x.lt(0) ? "−" : ""}${c}${money(x.abs())}`;
};

/** "Fifty-four thousand two hundred eighty rupees only" (Indian grouping for ₹). */
export function amountWords(v: Dec, c: string) {
  const whole = v.floor();
  const cents = v.minus(whole).mul(100).toDecimalPlaces(0).toNumber();
  const unit =
    c === "₹"
      ? ["rupees", "paise"]
      : c === "£"
        ? ["pounds", "pence"]
        : c === "€"
          ? ["euros", "cents"]
          : c === "$"
            ? ["dollars", "cents"]
            : ["", "hundredths"];
  const s = `${words(BigInt(whole.toFixed(0)), c === "₹")}${unit[0] ? " " + unit[0] : ""}${cents ? ` and ${words(BigInt(cents))} ${unit[1]}` : ""} only`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const NUM = /^[−-]?\d+(?:\.\d+)?$/;
/**
 * Lines of comma- (or |-) separated fields with numbers at the end: "Website design, 1, 40000". `nums` numbers are
 * read from the right; the rest of the line is the text, commas and all.
 */
export function parseRows(text: unknown, what: string, nums: number, hint: string, max = 40) {
  const out: { text: string[]; n: number[] }[] = [];
  for (const raw of String(text ?? "").split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const parts = l.split(l.includes("|") ? "|" : ",").map((p) => p.trim());
    const tail = parts.slice(-nums);
    if (parts.length <= nums || !tail.every((p) => NUM.test(p.replace(/%$/, ""))))
      throw new ToolError(`${what}: write each line as ${hint} ("${cut(l, 30)}").`);
    const n = tail.map((p) => Number(p.replace(/%$/, "").replace("−", "-")));
    if (n.some((x) => Math.abs(x) > 1e12)) throw new ToolError(`${what}: a number is too large ("${cut(l, 30)}").`);
    out.push({ text: parts.slice(0, -nums), n });
  }
  if (out.length > max) throw new ToolError(`${what}: up to ${max} lines.`);
  return out;
}

/** Words packed into lines of at most `n` characters (long words are cut). */
export function wrapText(text: string, n: number) {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const cand = line ? `${line} ${w}` : w;
    if (cand.length <= n) line = cand;
    else {
      if (line) out.push(line);
      line = w.length > n ? w.slice(0, n) : w;
    }
  }
  if (line) out.push(line);
  return out;
}

export const linesOf = (s: unknown, max = 5) =>
  String(s ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, max);

type Block = { label: string; lines: string[] };
export type DocSpec = {
  title: string;
  /** Under the title, right-aligned: number, dates. */
  sub: string[];
  from: string[];
  blocks: Block[];
  head: string[];
  /** Column widths as shares of the table width, and which are right-aligned (numbers). */
  widths: number[];
  right: boolean[];
  rows: string[][];
  /** Letter paragraphs, after the address blocks. */
  body?: string[];
  totals: [string, string][];
  /** The last total is the grand total, set large on a band. */
  words?: string;
  notes?: string[];
  footer?: string;
  signature?: string[];
};

const INK = "#2B2838";
const SOFT = "#5D5869";

export function docSvg(s: DocSpec) {
  const W = 800;
  const L = 40;
  const R = W - 40;
  const t = (
    x: number,
    y: number,
    str: string,
    o: { anchor?: string; w?: number; size?: number; fill?: string } = {},
  ) =>
    `<text x="${x}" y="${y}" text-anchor="${o.anchor ?? "start"}" font-size="${o.size ?? 14}" font-weight="${o.w ?? 400}" fill="${o.fill ?? INK}">${str}</text>`;
  const p: string[] = [];
  // Header: sender on the left, title and references on the right.
  const [name = "", ...addr] = s.from;
  p.push(t(L, 64, esc(cut(name, 40)), { w: 700, size: 22 }));
  addr.slice(0, 4).forEach((a, i) => p.push(t(L, 90 + i * 20, esc(cut(a, 56)), { size: 13, fill: SOFT })));
  p.push(t(R, 64, esc(s.title), { anchor: "end", w: 700, size: 22 }));
  s.sub
    .slice(0, 5)
    .forEach((a, i) => p.push(t(R, 90 + i * 20, esc(cut(a, 40)), { anchor: "end", size: 13, fill: SOFT })));
  let y = Math.max(90 + Math.min(addr.length, 4) * 20, 90 + Math.min(s.sub.length, 5) * 20) + 8;
  p.push(`<line x1="${L}" y1="${y}" x2="${R}" y2="${y}" stroke="${INK}" stroke-opacity=".2"/>`);
  y += 32;
  // Address blocks side by side.
  const bw = (R - L) / Math.max(1, s.blocks.length);
  let tallest = 0;
  s.blocks.forEach((b, i) => {
    const x = L + i * bw;
    p.push(t(x, y, esc(b.label), { size: 12, w: 700, fill: SOFT }));
    b.lines
      .slice(0, 6)
      .forEach((l, j) =>
        p.push(t(x, y + 22 + j * 19, esc(cut(l, Math.floor(bw / 7.6))), { w: j === 0 ? 700 : 400, size: 14 })),
      );
    tallest = Math.max(tallest, Math.min(b.lines.length, 6));
  });
  y += s.blocks.length ? 22 + tallest * 19 + 20 : 0;
  // Letter text, wrapped at about 96 characters a line.
  for (const para of s.body ?? []) {
    for (const l of wrapText(para, 96)) {
      p.push(t(L, y, esc(l), { size: 14 }));
      y += 21;
    }
    y += 12;
  }
  // Item table.
  const tw = R - L;
  const xs: number[] = [];
  s.widths.reduce((acc, w) => (xs.push(acc), acc + w * tw), L);
  const cell = (c: number, yy: number, str: string, w = 400) => {
    const width = s.widths[c]! * tw;
    const max = Math.max(2, Math.floor((width - 16) / 7.4));
    return s.right[c]
      ? t(xs[c]! + width - 10, yy, esc(cut(str, max)), { anchor: "end", w })
      : t(xs[c]! + 10, yy, esc(cut(str, max)), { w });
  };
  if (s.head.length) {
    p.push(`<rect x="${L}" y="${y}" width="${tw}" height="34" fill="#F7F2E8"/>`);
    s.head.forEach((h, c) => p.push(cell(c, y + 22, h, 700)));
    y += 34;
    s.rows.forEach((r, i) => {
      if (i % 2) p.push(`<rect x="${L}" y="${y}" width="${tw}" height="30" fill="#FBF9F4"/>`);
      r.forEach((v, c) => p.push(cell(c, y + 20, v)));
      y += 30;
    });
    p.push(`<line x1="${L}" y1="${y}" x2="${R}" y2="${y}" stroke="${INK}" stroke-opacity=".2"/>`);
    y += 28;
  }
  // Totals, right side; the last one on a band.
  s.totals.forEach(([k, v], i) => {
    const last = i === s.totals.length - 1;
    if (last) {
      p.push(`<rect x="${W / 2}" y="${y - 22}" width="${R - W / 2}" height="40" fill="#CFE3D2"/>`);
      p.push(
        t(W / 2 + 12, y + 4, esc(k), { w: 700, size: 17 }),
        t(R - 12, y + 4, esc(v), { anchor: "end", w: 700, size: 17 }),
      );
      y += 44;
    } else {
      p.push(t(W / 2 + 12, y, esc(k), { size: 14, fill: SOFT }), t(R - 12, y, esc(v), { anchor: "end", size: 14 }));
      y += 24;
    }
  });
  if (s.words) {
    p.push(t(L, y + 4, esc(cut(s.words, 105)), { size: 13, fill: SOFT }));
    y += 28;
  }
  for (const n of (s.notes ?? []).slice(0, 6)) {
    p.push(t(L, y + 4, esc(cut(n, 105)), { size: 13, fill: SOFT }));
    y += 20;
  }
  if (s.signature?.length) {
    y += 56;
    const sw = (R - L) / s.signature.length;
    s.signature.forEach((sg, i) => {
      const x = L + i * sw;
      p.push(
        `<line x1="${x}" y1="${y}" x2="${x + sw - 40}" y2="${y}" stroke="${INK}" stroke-opacity=".4"/>`,
        t(x, y + 20, esc(cut(sg, Math.floor((sw - 40) / 6.4))), { size: 12, fill: SOFT }),
      );
    });
    y += 24;
  }
  y += 40;
  if (s.footer) {
    p.push(t(W / 2, y, esc(cut(s.footer, 110)), { anchor: "middle", size: 12, fill: SOFT }));
    y += 24;
  }
  const H = Math.max(y + 16, 600);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Nunito, Segoe UI, Roboto, sans-serif">`,
    `<rect width="${W}" height="${H}" fill="#FFFFFF"/>`,
    `<rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="${INK}" stroke-width="2" rx="8"/>`,
    ...p,
    `</svg>`,
  ].join("");
}

/** Shared "items × rate, less discount, plus one tax" totals for simple invoices and notes. */
export function itemTotals(items: { qty: number; rate: number }[], discountPct: number, taxPct: number) {
  const sub = items.reduce((a, i) => a.plus(d(i.qty).mul(i.rate).toDecimalPlaces(2)), d(0));
  const disc = sub.mul(discountPct).div(100).toDecimalPlaces(2);
  const taxable = sub.minus(disc);
  const tax = taxable.mul(taxPct).div(100).toDecimalPlaces(2);
  return { sub, disc, taxable, tax, total: taxable.plus(tax) };
}
