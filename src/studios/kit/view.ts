// The canvas view the board and diagram studios share: screen = world × k + (x, y).

export type View = { x: number; y: number; k: number };
export type Pt = { x: number; y: number };

export const MIN_K = 0.1;
export const MAX_K = 8;
const clampK = (k: number) => Math.min(MAX_K, Math.max(MIN_K, k));

export const toWorld = (v: View, p: Pt): Pt => ({ x: (p.x - v.x) / v.k, y: (p.y - v.y) / v.k });

/** Zooms by `f` keeping the world point under screen point `p` where it is. */
export function zoomAt(v: View, f: number, p: Pt): View {
  const k = clampK(v.k * f);
  const w = toWorld(v, p);
  return { k, x: p.x - w.x * k, y: p.y - w.y * k };
}

/** Two fingers moved from (a0, b0) to (a1, b1): pan with their midpoint and zoom with their spread. */
export function pinch(v: View, a0: Pt, b0: Pt, a1: Pt, b1: Pt): View {
  const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1;
  const d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y) || 1;
  const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
  const m1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
  const w = toWorld(v, m0);
  const k = clampK((v.k * d1) / d0);
  return { k, x: m1.x - w.x * k, y: m1.y - w.y * k };
}

/** The view that fits a world box into a w × h screen with a margin, never zooming in past 1.5. */
export function fit(box: { x: number; y: number; w: number; h: number }, w: number, h: number, pad = 24): View {
  const k = clampK(Math.min((w - 2 * pad) / Math.max(box.w, 1), (h - 2 * pad) / Math.max(box.h, 1), 1.5));
  return { k, x: (w - box.w * k) / 2 - box.x * k, y: (h - box.h * k) / 2 - box.y * k };
}

/** Rounds to the nearest grid line when snapping is on. */
export const snap = (n: number, grid: number, on: boolean) => (on ? Math.round(n / grid) * grid : n);
