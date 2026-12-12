// Sun (NOAA solar calculator equations) and Moon (Meeus, Astronomical Algorithms, ch. 47-49) for dates and places.
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const sin = (d: number) => Math.sin(rad(d));
const cos = (d: number) => Math.cos(rad(d));

/** Julian day of a UTC millisecond time. */
export const jd = (ms: number) => ms / 86400000 + 2440587.5;
export const fromJd = (j: number) => (j - 2440587.5) * 86400000;

function sunAt(j: number) {
  const T = (j - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C =
    sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    sin(2 * M) * (0.019993 - 0.000101 * T) +
    sin(3 * M) * 0.000289;
  const app = L0 + C - 0.00569 - 0.00478 * sin(125.04 - 1934.136 * T);
  const eps =
    23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * cos(125.04 - 1934.136 * T);
  const dec = deg(Math.asin(sin(eps) * sin(app)));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eqt =
    4 *
    deg(
      y * sin(2 * L0) -
        2 * e * sin(M) +
        4 * e * y * sin(M) * cos(2 * L0) -
        0.5 * y * y * sin(4 * L0) -
        1.25 * e * e * sin(2 * M),
    );
  return { dec, eqt };
}

export type SunDay = { noon: number; rise: number | null; set: number | null; polar: "day" | "night" | null };

/**
 * Sun times for a UTC calendar day (ms of 00:00 UTC of the local date shifted by the zone), as UTC ms.
 * `alt` is the Sun's centre altitude: −0.833° for sunrise/sunset, −6 civil, −12 nautical, −18 astronomical twilight.
 */
export function sunDay(day0Utc: number, lat: number, lon: number, alt = -0.833): SunDay {
  const at = (minutesUtc: number) => sunAt(jd(day0Utc + minutesUtc * 60000));
  let noonMin = 720 - 4 * lon - at(720 - 4 * lon).eqt;
  noonMin = 720 - 4 * lon - at(noonMin).eqt;
  const event = (sign: 1 | -1): number | null | "day" | "night" => {
    let t = noonMin;
    for (let i = 0; i < 3; i++) {
      const { dec, eqt } = at(t);
      const c = (sin(alt) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec));
      if (c < -1) return "day";
      if (c > 1) return "night";
      t = 720 - 4 * lon - eqt + sign * 4 * deg(Math.acos(c));
    }
    return day0Utc + t * 60000;
  };
  const r = event(-1);
  const s = event(1);
  const polar = r === "day" || s === "day" ? "day" : r === "night" || s === "night" ? "night" : null;
  return {
    noon: day0Utc + noonMin * 60000,
    rise: typeof r === "number" ? r : null,
    set: typeof s === "number" ? s : null,
    polar,
  };
}

/** ΔT = TT − UT in seconds (Espenak & Meeus polynomial for 2005–2050). */
export const deltaT = (year: number) => {
  const t = year - 2000;
  return 62.92 + 0.32217 * t + 0.005589 * t * t;
};

/** UTC ms of the true lunar phase nearest k (integer + 0, 0.25, 0.5, 0.75), Meeus ch. 49. */
export function moonPhase(k: number): number {
  const T = k / 1236.85;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T - 0.00000011 * T ** 3;
  const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4;
  const Fa = 160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4;
  const O = 124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3;
  const ph = Math.round((k - Math.floor(k)) * 4) % 4;
  let c: number;
  if (ph === 0 || ph === 2) {
    const nw = ph === 0;
    c =
      (nw ? -0.4072 : -0.40614) * sin(Mp) +
      (nw ? 0.17241 : 0.17302) * E * sin(M) +
      (nw ? 0.01608 : 0.01614) * sin(2 * Mp) +
      (nw ? 0.01039 : 0.01043) * sin(2 * Fa) +
      (nw ? 0.00739 : 0.00734) * E * sin(Mp - M) -
      (nw ? 0.00514 : 0.00515) * E * sin(Mp + M) +
      (nw ? 0.00208 : 0.00209) * E * E * sin(2 * M) -
      0.00111 * sin(Mp - 2 * Fa) -
      0.00057 * sin(Mp + 2 * Fa) +
      0.00056 * E * sin(2 * Mp + M) -
      0.00042 * sin(3 * Mp) +
      0.00042 * E * sin(M + 2 * Fa) +
      0.00038 * E * sin(M - 2 * Fa) -
      0.00024 * E * sin(2 * Mp - M) -
      0.00017 * sin(O) -
      0.00007 * sin(Mp + 2 * M) +
      0.00004 * sin(2 * Mp - 2 * Fa) +
      0.00004 * sin(3 * M) +
      0.00003 * sin(Mp + M - 2 * Fa) +
      0.00003 * sin(2 * Mp + 2 * Fa) -
      0.00003 * sin(Mp + M + 2 * Fa) +
      0.00003 * sin(Mp - M + 2 * Fa) -
      0.00002 * sin(Mp - M - 2 * Fa) -
      0.00002 * sin(3 * Mp + M) +
      0.00002 * sin(4 * Mp);
  } else {
    c =
      -0.62801 * sin(Mp) +
      0.17172 * E * sin(M) -
      0.01183 * E * sin(Mp + M) +
      0.00862 * sin(2 * Mp) +
      0.00804 * sin(2 * Fa) +
      0.00454 * E * sin(Mp - M) +
      0.00204 * E * E * sin(2 * M) -
      0.0018 * sin(Mp - 2 * Fa) -
      0.0007 * sin(Mp + 2 * Fa) -
      0.0004 * sin(3 * Mp) -
      0.00034 * E * sin(2 * Mp - M) +
      0.00032 * E * sin(M + 2 * Fa) +
      0.00032 * E * sin(M - 2 * Fa) -
      0.00028 * E * E * sin(Mp + 2 * M) +
      0.00027 * E * sin(2 * Mp + M) -
      0.00017 * sin(O) -
      0.00005 * sin(Mp - M - 2 * Fa) +
      0.00004 * sin(2 * Mp + 2 * Fa) -
      0.00004 * sin(Mp + M + 2 * Fa) +
      0.00004 * sin(Mp - 2 * M) +
      0.00003 * sin(Mp + M - 2 * Fa) +
      0.00003 * sin(3 * M) +
      0.00002 * sin(2 * Mp - 2 * Fa) +
      0.00002 * sin(Mp - M + 2 * Fa) -
      0.00002 * sin(3 * Mp + M);
    const W =
      0.00306 -
      0.00038 * E * cos(M) +
      0.00026 * cos(Mp) -
      0.00002 * cos(Mp - M) +
      0.00002 * cos(Mp + M) +
      0.00002 * cos(2 * Fa);
    c += ph === 1 ? W : -W;
  }
  const As: [number, number, number][] = [
    [299.77, 0.107408, 0.000325],
    [251.88, 0.016321, 0.000165],
    [251.83, 26.651886, 0.000164],
    [349.42, 36.412478, 0.000126],
    [84.66, 18.206239, 0.00011],
    [141.74, 53.303771, 0.000062],
    [207.14, 2.453732, 0.00006],
    [154.84, 7.30686, 0.000056],
    [34.52, 27.261239, 0.000047],
    [207.19, 0.121824, 0.000042],
    [291.34, 1.844379, 0.00004],
    [161.72, 24.198154, 0.000037],
    [239.56, 25.513099, 0.000035],
    [331.55, 3.592518, 0.000023],
  ];
  let extra = As.reduce((s, [a, b, w]) => s + w * sin(a + b * k), 0);
  extra += -0.000325 * sin(299.77 + 0.107408 * k) + 0.000325 * sin(299.77 + 0.107408 * k - 0.009173 * T * T);
  jde += c + extra;
  const ms = fromJd(jde);
  return ms - deltaT(new Date(ms).getUTCFullYear()) * 1000;
}

/** Phases (0 new, 1 first quarter, 2 full, 3 last quarter) between two UTC ms times, in order. */
export function phasesBetween(from: number, to: number) {
  const out: { type: number; at: number }[] = [];
  const year = (ms: number) => 2000 + (ms - Date.UTC(2000, 0, 6)) / (365.25 * 86400000);
  let k = Math.floor((year(from) - 2000) * 12.3685) - 1;
  for (;;) {
    for (let q = 0; q < 4; q++) {
      const at = moonPhase(k + q / 4);
      if (at > to) return out;
      if (at >= from) out.push({ type: q, at });
    }
    k++;
  }
}

/** Fraction of the Moon's disc lit and whether it's waxing, at a UTC time (Meeus ch. 48, low precision). */
export function illumination(ms: number) {
  const T = (jd(ms) - 2451545) / 36525;
  const D = 297.8501921 + 445267.1114034 * T;
  const M = 357.5291092 + 35999.0502909 * T;
  const Mp = 134.9633964 + 477198.8675055 * T;
  const i =
    180 -
    D -
    6.289 * sin(Mp) +
    2.1 * sin(M) -
    1.274 * sin(2 * D - Mp) -
    0.658 * sin(2 * D) -
    0.214 * sin(2 * Mp) -
    0.11 * sin(D);
  return { lit: (1 + cos(i)) / 2, waxing: ((D % 360) + 360) % 360 < 180 };
}
