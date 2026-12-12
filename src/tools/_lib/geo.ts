// Coordinates on the WGS-84 ellipsoid: parsing, distance (Vincenty), bearing and UTM (Krüger series).
import { ToolError } from "../../core/types";

export const A = 6378137;
export const F = 1 / 298.257223563;
const B = A * (1 - F);
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** "51.5074, -0.1278", "51°30′26.6″N 0°7′40.1″W", "51 30.44 N 0 7.67 W" → [lat, lon]. */
export function parseLatLon(s: unknown): [number, number] {
  const t = String(s ?? "")
    .trim()
    .replace(/[°º′'″"]/g, " ")
    .replace(/\s+/g, " ");
  const hemi = [...t.matchAll(/[NSEW]/gi)].map((m) => m[0].toUpperCase());
  let parts: string[];
  if (hemi.length === 2)
    parts = t
      .split(/[NSEW]/i)
      .map((p) => p.replace(/,/g, " ").trim())
      .filter(Boolean);
  else parts = (/[,;]/.test(t) ? t.split(/[,;]/) : t.split(" ")).map((p) => p.trim());
  if (parts.length !== 2)
    throw new ToolError(`Write a point as "lat, lon", like 51.5074, -0.1278 ("${t.slice(0, 30)}").`);
  const one = (p: string, h?: string) => {
    const n = p.split(" ").filter(Boolean).map(Number);
    if (!n.length || n.length > 3 || n.some((x) => !Number.isFinite(x)) || n.slice(1).some((x) => x < 0 || x >= 60))
      throw new ToolError(`"${p}" isn't a coordinate.`);
    const sign = n[0]! < 0 || Object.is(n[0], -0) ? -1 : 1;
    const v = sign * (Math.abs(n[0]!) + (n[1] ?? 0) / 60 + (n[2] ?? 0) / 3600);
    return h === "S" || h === "W" ? -Math.abs(v) : v;
  };
  let lat = one(parts[0]!, hemi[0]);
  let lon = one(parts[1]!, hemi[1]);
  if (hemi[0] === "E" || hemi[0] === "W") [lat, lon] = [lon, lat];
  if (Math.abs(lat) > 90) throw new ToolError("Latitude runs from −90 to 90.");
  if (Math.abs(lon) > 180) throw new ToolError("Longitude runs from −180 to 180.");
  return [lat, lon];
}

/** Great-circle distance on a sphere of the mean radius 6,371.0088 km. */
export function haversine(a: [number, number], b: [number, number]) {
  const [p1, p2] = [rad(a[0]), rad(b[0])];
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Vincenty's inverse formula on WGS-84: metres and initial bearing; null when it doesn't converge (near-antipodal). */
export function vincenty(a: [number, number], b: [number, number]): { m: number; bearing: number } | null {
  const L = rad(b[1] - a[1]);
  const U1 = Math.atan((1 - F) * Math.tan(rad(a[0])));
  const U2 = Math.atan((1 - F) * Math.tan(rad(b[0])));
  const [s1, c1, s2, c2] = [Math.sin(U1), Math.cos(U1), Math.sin(U2), Math.cos(U2)];
  let lam = L;
  for (let i = 0; i < 200; i++) {
    const sl = Math.sin(lam);
    const cl = Math.cos(lam);
    const sinS = Math.hypot(c2 * sl, c1 * s2 - s1 * c2 * cl);
    if (sinS === 0) return { m: 0, bearing: 0 };
    const cosS = s1 * s2 + c1 * c2 * cl;
    const sig = Math.atan2(sinS, cosS);
    const sinA = (c1 * c2 * sl) / sinS;
    const cos2A = 1 - sinA * sinA;
    const cos2Sm = cos2A ? cosS - (2 * s1 * s2) / cos2A : 0;
    const C = (F / 16) * cos2A * (4 + F * (4 - 3 * cos2A));
    const prev = lam;
    lam = L + (1 - C) * F * sinA * (sig + C * sinS * (cos2Sm + C * cosS * (-1 + 2 * cos2Sm * cos2Sm)));
    if (Math.abs(lam - prev) < 1e-12) {
      const u2 = (cos2A * (A * A - B * B)) / (B * B);
      const AA = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
      const BB = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
      const dS =
        BB *
        sinS *
        (cos2Sm +
          (BB / 4) *
            (cosS * (-1 + 2 * cos2Sm ** 2) - (BB / 6) * cos2Sm * (-3 + 4 * sinS ** 2) * (-3 + 4 * cos2Sm ** 2)));
      const brg = deg(Math.atan2(c2 * Math.sin(lam), c1 * s2 - s1 * c2 * Math.cos(lam)));
      return { m: B * AA * (sig - dS), bearing: (brg + 360) % 360 };
    }
  }
  return null;
}

/** Midpoint along the great circle. */
export function midpoint(a: [number, number], b: [number, number]): [number, number] {
  const [p1, l1, p2] = [rad(a[0]), rad(a[1]), rad(b[0])];
  const dl = rad(b[1] - a[1]);
  const bx = Math.cos(p2) * Math.cos(dl);
  const by = Math.cos(p2) * Math.sin(dl);
  const p = Math.atan2(Math.sin(p1) + Math.sin(p2), Math.hypot(Math.cos(p1) + bx, by));
  const l = l1 + Math.atan2(by, Math.cos(p1) + bx);
  return [deg(p), ((deg(l) + 540) % 360) - 180];
}

const N_ = F / (2 - F);
const AA = (A / (1 + N_)) * (1 + N_ ** 2 / 4 + N_ ** 4 / 64);
const ALPHA = [
  N_ / 2 - (2 * N_ ** 2) / 3 + (5 * N_ ** 3) / 16,
  (13 * N_ ** 2) / 48 - (3 * N_ ** 3) / 5,
  (61 * N_ ** 3) / 240,
];
const BETA = [N_ / 2 - (2 * N_ ** 2) / 3 + (37 * N_ ** 3) / 96, N_ ** 2 / 48 + N_ ** 3 / 15, (17 * N_ ** 3) / 480];
const DELTA = [2 * N_ - (2 * N_ ** 2) / 3 - 2 * N_ ** 3, (7 * N_ ** 2) / 3 - (8 * N_ ** 3) / 5, (56 * N_ ** 3) / 15];
const K0 = 0.9996;
const BANDS = "CDEFGHJKLMNPQRSTUVWX";

export type Utm = { zone: number; band: string; e: number; n: number; south: boolean };

/** UTM zone with the Norway and Svalbard exceptions. */
export function utmZone(lat: number, lon: number) {
  let z = Math.floor((lon + 180) / 6) + 1;
  if (z > 60) z = 60;
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) z = 32;
  if (lat >= 72 && lat < 84 && lon >= 0 && lon < 42) z = lon < 9 ? 31 : lon < 21 ? 33 : lon < 33 ? 35 : 37;
  return z;
}

export function toUtm(lat: number, lon: number, force?: number): Utm {
  if (lat < -80 || lat > 84) throw new ToolError("UTM covers latitudes from 80° S to 84° N.");
  const zone = force ?? utmZone(lat, lon);
  const l0 = rad((zone - 1) * 6 - 180 + 3);
  const phi = rad(lat);
  const c = (2 * Math.sqrt(N_)) / (1 + N_);
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - c * Math.atanh(c * Math.sin(phi)));
  const dl = rad(lon) - l0;
  const xi = Math.atan(t / Math.cos(dl));
  const eta = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t));
  let E = eta;
  let N = xi;
  ALPHA.forEach((a, j) => {
    E += a * Math.cos(2 * (j + 1) * xi) * Math.sinh(2 * (j + 1) * eta);
    N += a * Math.sin(2 * (j + 1) * xi) * Math.cosh(2 * (j + 1) * eta);
  });
  const south = lat < 0;
  return {
    zone,
    band: BANDS[Math.min(19, Math.floor((lat + 80) / 8))]!,
    e: 500000 + K0 * AA * E,
    n: (south ? 10000000 : 0) + K0 * AA * N,
    south,
  };
}

export function fromUtm(zone: number, south: boolean, e: number, n: number): [number, number] {
  const xi = (n - (south ? 10000000 : 0)) / (K0 * AA);
  const eta = (e - 500000) / (K0 * AA);
  let xp = xi;
  let ep = eta;
  BETA.forEach((b, j) => {
    xp -= b * Math.sin(2 * (j + 1) * xi) * Math.cosh(2 * (j + 1) * eta);
    ep -= b * Math.cos(2 * (j + 1) * xi) * Math.sinh(2 * (j + 1) * eta);
  });
  const chi = Math.asin(Math.sin(xp) / Math.cosh(ep));
  let phi = chi;
  DELTA.forEach((d, j) => (phi += d * Math.sin(2 * (j + 1) * chi)));
  const lon = (zone - 1) * 6 - 180 + 3 + deg(Math.atan(Math.sinh(ep) / Math.cos(xp)));
  return [deg(phi), lon];
}

/** 51.5074 → 51° 30′ 26.64″ N */
export function dms(v: number, pos: string, neg: string, dp = 2) {
  const a = Math.abs(v);
  let d = Math.floor(a);
  let m = Math.floor((a - d) * 60);
  let s = +((a - d - m / 60) * 3600).toFixed(dp);
  if (s >= 60) {
    s = 0;
    m += 1;
  }
  if (m >= 60) {
    m = 0;
    d += 1;
  }
  return `${d}° ${m}′ ${s.toFixed(dp)}″ ${v < 0 ? neg : pos}`;
}
