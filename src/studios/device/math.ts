// The sums behind the sensor tools, kept apart so they can be tested with made-up readings.

const DEG = 180 / Math.PI;

/** Compass heading from the rotation vector's azimuth (−180…180), as 0…360 clockwise from north. */
export const heading = (azimuth: number) => ((azimuth % 360) + 360) % 360;

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export const cardinal = (deg: number) => POINTS[Math.round(heading(deg) / 45) % 8]!;

/**
 * Tilt from gravity (m/s²) in the phone's axes. Lying flat: x is the left–right tilt and y the top–bottom tilt.
 * Standing on an edge: `edge` is the angle off vertical in the screen's plane.
 */
export function tilt(g: number[]) {
  const [x = 0, y = 0, z = 0] = g;
  const flat = Math.abs(z) >= Math.hypot(x, y);
  return {
    flat,
    x: Math.atan2(x, Math.abs(z)) * DEG,
    y: Math.atan2(y, Math.abs(z)) * DEG,
    edge: Math.atan2(x, Math.abs(y) || 1e-9) * DEG,
  };
}

/** Great-circle distance in metres. */
export function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A trip from GPS fixes: fixes worse than 30 m, and jumps faster than 100 m/s, are left out of the distance. */
export function trip(fixes: { lat: number; lon: number; speed: number; accuracy: number; time: number }[]) {
  let dist = 0;
  let max = 0;
  let prev: (typeof fixes)[number] | null = null;
  for (const f of fixes) {
    if (f.speed > max) max = f.speed;
    if (f.accuracy < 0 || f.accuracy > 30) continue;
    if (prev) {
      const d = metres(prev, f);
      const dt = (f.time - prev.time) / 1000;
      // A jump isn't travel, and the next fix is measured from the last good one, not from the jump.
      if (!(dt > 0 && d / dt < 100)) continue;
      dist += d;
    }
    prev = f;
  }
  const secs = fixes.length > 1 ? (fixes.at(-1)!.time - fixes[0]!.time) / 1000 : 0;
  return { dist, max, avg: secs > 0 ? dist / secs : 0, secs };
}

/** Clicks a second, and the rate needed for the label. */
export const cps = (clicks: number, ms: number) => (ms > 0 ? clicks / (ms / 1000) : 0);

/** The display's refresh rate from frame times: the median interval, snapped to a common rate when close. */
export function refreshRate(times: number[]) {
  const d = times
    .slice(1)
    .map((t, i) => t - times[i]!)
    .filter((x) => x > 0)
    .sort((a, b) => a - b);
  if (d.length < 10) return null;
  const median = d[Math.floor(d.length / 2)]!;
  const hz = 1000 / median;
  const snap = [24, 30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240].find((r) => Math.abs(r - hz) / r < 0.03);
  const dropped = d.filter((x) => x > median * 1.5).length;
  return { hz: snap ?? Math.round(hz * 10) / 10, measured: hz, dropped, frames: d.length };
}
