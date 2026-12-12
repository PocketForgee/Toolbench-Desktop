// Shared bits for the picture generators that draw SVG (placeholders, backgrounds, avatars, cards).
import { ToolError } from "../../core/types";
import { colorOpt, hex } from "./color";

export { esc } from "./doc";

/** A repeatable random stream from a seed (mulberry32), so the same seed gives the same picture. */
export function seeded(seed: number) {
  let a = Math.floor(Number.isFinite(seed) ? seed : 1) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number of pixels within limits, or a clear error. */
export function px(v: unknown, what: string, lo = 1, hi = 8192): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < lo || n > hi) throw new ToolError(`${what} must be from ${lo} to ${hi} pixels.`);
  return n;
}

/** Any CSS colour option as #rrggbb (or #rrggbbaa). */
export const col = (v: unknown, what = "Colour") => hex(colorOpt(v, what));

/** Greedy word wrap to at most `max` characters a line and `lines` lines (the last ends in …). */
export function wrap(text: string, max: number, lines: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.trim().split(/\s+/).filter(Boolean)) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= max) cur += " " + w;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    kept[lines - 1] = kept[lines - 1]!.replace(/\s*\S*$/, "") + "…";
    return kept;
  }
  return out;
}

export const FONT = "'Nunito', 'Segoe UI', Roboto, Arial, sans-serif";

/** Black or white, whichever reads better on this background. */
export function inkOn(bg: string): string {
  const c = colorOpt(bg, "Colour");
  const l = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * l(c.r) + 0.7152 * l(c.g) + 0.0722 * l(c.b) > 0.4 ? "#111111" : "#ffffff";
}

export const SIZE_PRESETS: [string, string][] = [
  ["1920x1080", "Desktop 1920 × 1080"],
  ["2560x1440", "QHD 2560 × 1440"],
  ["3840x2160", "4K 3840 × 2160"],
  ["1170x2532", "Phone 1170 × 2532"],
  ["1080x1080", "Square 1080"],
  ["1200x630", "Link preview 1200 × 630"],
];
export const sizeOf = (s: unknown): [number, number] => {
  const m = /^(\d+)x(\d+)$/.exec(String(s));
  if (!m) throw new ToolError("Pick a size.");
  return [px(m[1], "Width"), px(m[2], "Height")];
};

/** A map entry by an option's value, never an inherited one ("toString"). */
export const own = <T>(m: Record<string, T>, k: unknown): T | undefined =>
  Object.hasOwn(m, String(k)) ? m[String(k)] : undefined;
