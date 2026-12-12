// Small SVG helpers for the design generators.

/** An SVG as a CSS url(): single quotes inside, and only the characters CSS and URLs need escaped. */
export const svgUrl = (svg: string) =>
  `url("data:image/svg+xml,${svg
    .replace(/"/g, "'")
    .replace(/\s*\n\s*/g, "")
    .replace(/[<>#%{}]/g, encodeURIComponent)}")`;

/** A smooth path through points (Catmull-Rom turned into cubic Béziers). */
export function smoothPath(pts: [number, number][]): string {
  const r = (n: number) => +n.toFixed(1);
  let d = `M${r(pts[0]![0])},${r(pts[0]![1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[i - 1] ?? pts[i]!, pts[i]!, pts[i + 1]!, pts[i + 2] ?? pts[i + 1]!];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${r(c1[0]!)},${r(c1[1]!)} ${r(c2[0]!)},${r(c2[1]!)} ${r(p2[0])},${r(p2[1])}`;
  }
  return d;
}
