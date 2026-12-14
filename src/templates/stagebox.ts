// Box maths for the preview window (Stage.tsx): fractions of the picture, so the preview's size never matters.
import type { Rect } from "../core/types";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const MIN = 0.04;

/** The largest box of `ratio` (pixel width / height) on a picture of `aspect`, placed like the engine's ratio crop. */
export function ratioRect(aspect: number, ratio: number, focus = "center"): Rect {
  let w = 1;
  let h = aspect / ratio;
  if (h > 1) {
    h = 1;
    w = ratio / aspect;
  }
  const kx = focus === "left" ? 0 : focus === "right" ? 1 : 0.5;
  const ky = focus === "top" ? 0 : focus === "bottom" ? 1 : 0.5;
  return { x: (1 - w) * kx, y: (1 - h) * ky, w, h };
}

/** "16:9" as 16/9, or null. */
export function ratioOf(s: unknown): number | null {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(s));
  return m ? Number(m[1]) / Number(m[2]) : null;
}

export type Grip = "move" | "nw" | "ne" | "sw" | "se";

/**
 * The box after dragging `grip` by (dx, dy), in fractions. A fixed `ratio` (pixel width / height) holds the
 * shape while resizing; the box stays on the picture and never shrinks below MIN.
 */
export function dragRect(r: Rect, grip: Grip, dx: number, dy: number, aspect: number, ratio: number | null): Rect {
  if (grip === "move") return { ...r, x: clamp(r.x + dx, 0, 1 - r.w), y: clamp(r.y + dy, 0, 1 - r.h) };
  const west = grip === "nw" || grip === "sw";
  const north = grip === "nw" || grip === "ne";
  // The corner opposite the grip stays put.
  const ax = west ? r.x + r.w : r.x;
  const ay = north ? r.y + r.h : r.y;
  let w = clamp(west ? r.w - dx : r.w + dx, MIN, west ? ax : 1 - ax);
  let h = clamp(north ? r.h - dy : r.h + dy, MIN, north ? ay : 1 - ay);
  if (ratio) {
    const k = ratio / aspect; // the box's width / height in fractions
    const maxW = west ? ax : 1 - ax;
    const maxH = north ? ay : 1 - ay;
    // Follow whichever side moved more, then fit both inside the room left.
    if (Math.abs(dx) >= Math.abs(dy) * k) h = w / k;
    else w = h * k;
    const s = Math.min(1, maxW / w, maxH / h);
    w *= s;
    h *= s;
    if (w < MIN || h < MIN) {
      const g = Math.max(MIN / w, MIN / h);
      w *= g;
      h *= g;
    }
  }
  return { x: west ? ax - w : ax, y: north ? ay - h : ay, w, h };
}

/** A box with its shape forced to `ratio`, kept around its centre and inside the picture. */
export function fitRatio(r: Rect, aspect: number, ratio: number): Rect {
  const k = ratio / aspect;
  let w = r.w;
  let h = w / k;
  if (h > r.h) {
    h = r.h;
    w = h * k;
  }
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
}

/** Rounded to 0.1 % for options kept in percent. */
export const pct1 = (f: number) => Math.round(f * 1000) / 10;
