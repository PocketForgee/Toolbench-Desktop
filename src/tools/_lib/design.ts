// The maker tools' layout engine: a design is boxes, ellipses, lines and text placed in millimetres on a card or
// page. The same design draws the SVG preview and the print PDF (engine job "doc-pdf", with Inter embedded), so
// what you see is what prints. Text is wrapped here, once, and sent line by line, so both wrap alike.
import interUrl from "../../design/fonts/inter-latin-opsz-normal.woff2?url";
import { ToolError } from "../../core/types";
import type { PdfBlock, PdfDoc } from "../../core/pdfdoc";
import { esc } from "./doc";

export type Align = "left" | "center" | "right";
export type El =
  | {
      t: "rect" | "ellipse";
      x: number;
      y: number;
      w: number;
      h: number;
      fill?: string;
      stroke?: string;
      sw?: number;
      r?: number;
    }
  | { t: "line"; x: number; y: number; w: number; h: number; stroke: string; sw?: number }
  /** Text from (x, y) at the top, `w` wide; size in points. `max` lines at most (the last gets "…"). */
  | {
      t: "text";
      x: number;
      y: number;
      w: number;
      text: string;
      size: number;
      bold?: boolean;
      color?: string;
      align?: Align;
      max?: number;
    };
export type Design = { w: number; h: number; bg: string; els: El[] };

export const PT = 25.4 / 72; // millimetres in a point
const LH = 1.32; // line height, as the engine sets it
const ASC = 0.055 + 0.96875; // top of the line to the baseline, in ems (Inter's ascender)
export const FONT = "Inter, 'Segoe UI', Roboto, Arial, sans-serif";

let ctx: CanvasRenderingContext2D | null | undefined;
/** Width of `s` in millimetres at `size` points, measured with Inter when there's a canvas, else estimated. */
export function textMm(s: string, size: number, bold = false) {
  if (ctx === undefined) {
    try {
      ctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    } catch {
      ctx = null;
    }
  }
  if (ctx) {
    ctx.font = `${bold ? 600 : 400} 100px Inter, sans-serif`;
    const w = ctx.measureText(s).width;
    if (w > 0) return (w / 100) * size * PT;
  }
  return s.length * size * PT * (bold ? 0.58 : 0.55);
}

/** Lines no wider than `w` mm; a word too long for a line is cut. At most `max` lines, the last ending "…". */
export function lines(text: string, size: number, bold: boolean, w: number, max = 50) {
  const out: string[] = [];
  const fits = (s: string) => textMm(s, size, bold) <= w;
  for (const para of clean(text).split("\n")) {
    let line = "";
    for (let word of para.split(/ +/)) {
      while (word && !fits(word)) {
        let n = word.length - 1;
        while (n > 1 && !fits(word.slice(0, n))) n--;
        if (line) out.push(line);
        out.push(word.slice(0, n));
        line = "";
        word = word.slice(n);
      }
      const cand = line ? `${line} ${word}` : word;
      if (fits(cand)) line = cand;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  if (out.length > max) {
    let last = out[max - 1]!;
    while (last && !fits(`${last}…`)) last = last.slice(0, -1);
    return [...out.slice(0, max - 1), `${last.trimEnd()}…`];
  }
  return out;
}

/** Control characters out (the engine uses two of them to switch bold and italic), tabs as spaces. */
const clean = (s: string) =>
  String(s ?? "")
    .replace(/\r/g, "")
    .replace(/\t/g, "    ")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "");

/** How tall a text element is, in millimetres. */
export const textH = (e: { text: string; size: number; bold?: boolean; w: number; max?: number }) =>
  lines(e.text, e.size, !!e.bold, e.w, e.max).length * e.size * LH * PT;

const hexOr = (c: string | undefined, or: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : or);
const n = (v: number) => Math.round(v * 100) / 100;

// ---------- SVG ----------

function svgEl(e: El) {
  if (e.t === "text") {
    const size = e.size * PT;
    const ls = lines(e.text, e.size, !!e.bold, e.w, e.max);
    const [x, anchor] =
      e.align === "center" ? [e.x + e.w / 2, "middle"] : e.align === "right" ? [e.x + e.w, "end"] : [e.x, "start"];
    return ls
      .map(
        (l, i) =>
          `<text x="${n(x)}" y="${n(e.y + (ASC + i * LH) * size)}" font-size="${n(size)}" font-weight="${e.bold ? 600 : 400}" fill="${hexOr(e.color, "#1f1f21")}" text-anchor="${anchor}" xml:space="preserve">${esc(l)}</text>`,
      )
      .join("");
  }
  const stroke = e.stroke
    ? ` stroke="${hexOr(e.stroke, "#1f1f21")}" stroke-width="${n((e.sw ?? 1) * PT)}" stroke-linecap="round"`
    : "";
  if (e.t === "line") return `<line x1="${n(e.x)}" y1="${n(e.y)}" x2="${n(e.x + e.w)}" y2="${n(e.y + e.h)}"${stroke}/>`;
  const fill = ` fill="${e.fill ? hexOr(e.fill, "#ffffff") : "none"}"`;
  if (e.t === "ellipse")
    return `<ellipse cx="${n(e.x + e.w / 2)}" cy="${n(e.y + e.h / 2)}" rx="${n(e.w / 2)}" ry="${n(e.h / 2)}"${fill}${stroke}/>`;
  const r = e.r ? ` rx="${n(Math.min(e.r, e.w / 2, e.h / 2))}"` : "";
  return `<rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.w)}" height="${n(e.h)}"${r}${fill}${stroke}/>`;
}

/** The design as an SVG file sized in millimetres (so it opens at print size). */
export function designSvg(d: Design) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(d.w)}mm" height="${n(d.h)}mm" viewBox="0 0 ${n(d.w)} ${n(d.h)}" font-family="${FONT}"><rect width="${n(d.w)}" height="${n(d.h)}" fill="${hexOr(d.bg, "#ffffff")}"/>${d.els.map(svgEl).join("")}</svg>`;
}

/** Several designs side by side in one preview (front and back), `gap` mm apart. */
export function designsSvg(ds: Design[], gap = 6) {
  const w = Math.max(...ds.map((d) => d.w));
  const h = ds.reduce((s, d) => s + d.h, 0) + gap * (ds.length - 1);
  let y = 0;
  const parts = ds.map((d) => {
    const g = `<g transform="translate(0 ${n(y)})"><rect width="${n(d.w)}" height="${n(d.h)}" fill="${hexOr(d.bg, "#ffffff")}" stroke="#d0ccd6" stroke-width="0.2"/>${d.els.map(svgEl).join("")}</g>`;
    y += d.h + gap;
    return g;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}mm" height="${n(h)}mm" viewBox="0 0 ${n(w)} ${n(h)}" font-family="${FONT}">${parts.join("")}</svg>`;
}

// ---------- PDF ----------

export type Print = {
  /** Extra background past the cut line, in mm (3 is usual for print shops). */
  bleed?: number;
  /** Crop marks at the corners, outside the bleed. */
  marks?: boolean;
  /** Repeat the card over A4 sheets for cutting at home. */
  sheet?: boolean;
};

/** Blocks drawing one design with its top-left corner at (ox, oy); boxes touching an edge run into the bleed. */
function blocks(d: Design, ox: number, oy: number, bleed: number): PdfBlock[] {
  const out: PdfBlock[] = [];
  const grow = (x: number, y: number, w: number, h: number) => {
    if (!bleed) return [x, y, w, h];
    const l = x <= 0.01 ? bleed : 0;
    const t = y <= 0.01 ? bleed : 0;
    const r = x + w >= d.w - 0.01 ? bleed : 0;
    const b = y + h >= d.h - 0.01 ? bleed : 0;
    return [x - l, y - t, w + l + r, h + t + b];
  };
  const [bx, by, bw, bh] = grow(0, 0, d.w, d.h);
  if (hexOr(d.bg, "#ffffff").toLowerCase() !== "#ffffff")
    out.push({ type: "shape", xMm: ox + bx!, yMm: oy + by!, wMm: bw!, hMm: bh!, fill: hexOr(d.bg, "#ffffff") });
  for (const e of d.els) {
    if (e.t === "text") {
      const ls = lines(e.text, e.size, !!e.bold, e.w, e.max);
      ls.forEach((l, i) => {
        if (!l) return;
        // A wide box so the engine never wraps again; alignment is done here against the real box.
        const tw = textMm(l, e.size, !!e.bold);
        const x = e.align === "center" ? e.x + (e.w - tw) / 2 : e.align === "right" ? e.x + e.w - tw : e.x;
        out.push({
          type: "at",
          xMm: ox + x,
          yMm: oy + e.y + i * e.size * LH * PT,
          wMm: Math.max(e.w, tw) + 50,
          block: { type: "text", text: l, size: e.size, bold: !!e.bold, color: hexOr(e.color, "#1f1f21"), gap: 0 },
        });
      });
      continue;
    }
    const [x, y, w, h] = e.t === "line" ? [e.x, e.y, e.w, e.h] : grow(e.x, e.y, e.w, e.h);
    out.push({
      type: "shape",
      kind: e.t === "rect" ? "rect" : e.t,
      xMm: ox + x!,
      yMm: oy + y!,
      wMm: w!,
      hMm: h!,
      fill: e.t === "line" ? "" : (e.fill ?? ""),
      stroke: e.stroke ?? "",
      width: e.sw ?? 1,
      radiusMm: e.t === "rect" ? (e.r ?? 0) : 0,
    });
  }
  return out;
}

const mark = (x: number, y: number, w: number, h: number): PdfBlock => ({
  type: "shape",
  kind: "line",
  xMm: x,
  yMm: y,
  wMm: w,
  hMm: h,
  stroke: "#000000",
  width: 0.25,
});

/** Print PDF pages for designs (one page each), with bleed, crop marks, or as cut-out sheets on A4. */
export function designPdf(ds: Design[], name: string, p: Print = {}): PdfDoc {
  if (!ds.length) throw new ToolError("There's nothing to print.");
  const d0 = ds[0]!;
  if (p.sheet) {
    const [pw, ph, m] = [210, 297, 8];
    const cols = Math.floor((pw - 2 * m) / d0.w);
    const rows = Math.floor((ph - 2 * m) / d0.h);
    if (!cols || !rows) throw new ToolError("This size is too big to repeat on an A4 sheet; save it on its own page.");
    const [gx, gy] = [(pw - cols * d0.w) / 2, (ph - rows * d0.h) / 2];
    const out: PdfBlock[] = [];
    ds.forEach((d, k) => {
      if (k) out.push({ type: "break" });
      // Cut guides in the margins, in line with every cut.
      for (let c = 0; c <= cols; c++) {
        const x = gx + c * d0.w;
        out.push(mark(x, 2, 0, gy - 4), mark(x, ph - gy + 2, 0, gy - 4));
      }
      for (let r = 0; r <= rows; r++) {
        const y = gy + r * d0.h;
        out.push(mark(2, y, gx - 4, 0), mark(pw - gx + 2, y, gx - 4, 0));
      }
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) out.push(...blocks(d, gx + c * d0.w, gy + r * d0.h, 0));
    });
    return { name, page: "a4", marginMm: 0, blocks: out, title: name };
  }
  const bleed = Math.max(0, Math.min(5, p.bleed ?? 0));
  const slug = p.marks ? 8 : 0;
  const off = bleed + slug;
  const out: PdfBlock[] = [];
  ds.forEach((d, k) => {
    if (k) out.push({ type: "break" });
    out.push(...blocks(d, off, off, bleed));
    if (p.marks) {
      const [L, T, R, B] = [off, off, off + d.w, off + d.h];
      const len = slug - 2;
      for (const x of [L, R]) out.push(mark(x, 0.5, 0, len), mark(x, B + bleed + 1.5, 0, len));
      for (const y of [T, B]) out.push(mark(0.5, y, len, 0), mark(R + bleed + 1.5, y, len, 0));
    }
  });
  return { name, page: `${n(d0.w + 2 * off)}x${n(d0.h + 2 * off)}`, marginMm: 0, blocks: out, title: name };
}

// ---------- option helpers for the makers ----------

/** Print options every card maker offers. */
export const PRINT_FIELDS = [
  {
    key: "print",
    label: "PDF",
    type: "segmented" as const,
    choices: [
      ["plain", "Trimmed"],
      ["bleed", "3 mm bleed + crop marks"],
      ["sheet", "A4 sheet to cut"],
    ] as [string, string][],
  },
];
export const printOf = (v: unknown): Print =>
  v === "bleed" ? { bleed: 3, marks: true } : v === "sheet" ? { sheet: true } : {};

/** A colour option as #rrggbb, or the fallback. */
export const colorOf = (v: unknown, or: string) => hexOr(String(v ?? ""), or);

/** Trimmed text from an option, at most `max` characters. */
export const str = (v: unknown, max = 200) =>
  clean(String(v ?? ""))
    .trim()
    .slice(0, max);

let inter: Promise<string> | null = null;
/** Inter inside the SVG, because a saved picture (and the PNG drawn from it) can't use the app's fonts. */
export async function withFont(svg: string) {
  inter ??= fetch(interUrl)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("font"))))
    .then((b) => {
      const u8 = new Uint8Array(b);
      let s = "";
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return `<style>@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${btoa(s)}) format("woff2")}</style>`;
    })
    .catch(() => {
      inter = null;
      return "";
    });
  const css = await inter;
  return css ? svg.replace(/^(<svg[^>]*>)/, `$1${css}`) : svg;
}
