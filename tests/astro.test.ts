import { describe, expect, test } from "vitest";
import { moonPhase, phasesBetween, sunDay } from "../src/tools/_lib/astro";
import { fromUtm, toUtm, vincenty, parseLatLon } from "../src/tools/_lib/geo";

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);

describe("moon phases (Meeus ch. 49)", () => {
  test("Meeus example 49.a: new moon 1977 Feb 18 3:37:42 TD", () => {
    // k = −283; the example's JDE is 2443192.65118, i.e. 03:37:42 TD, minus ΔT (48 s in 1977) ≈ 03:36:54 UT.
    const t = moonPhase(-283);
    expect(Math.abs(t - Date.UTC(1977, 1, 18, 3, 36, 54))).toBeLessThan(90_000);
  });
  test("2026 eclipses fall on the right phases", () => {
    const list = phasesBetween(Date.UTC(2026, 0, 1), Date.UTC(2027, 0, 1));
    const at = (type: number, y: number, m: number, d: number) =>
      list.find(
        (p) =>
          p.type === type && iso(p.at).startsWith(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`),
      );
    expect(at(0, 2026, 2, 17)).toBeTruthy(); // annular solar eclipse
    expect(at(2, 2026, 3, 3)).toBeTruthy(); // total lunar eclipse
    expect(at(0, 2026, 8, 12)).toBeTruthy(); // total solar eclipse
    expect(at(2, 2026, 8, 28)).toBeTruthy(); // partial lunar eclipse
    expect(list.filter((p) => p.type === 2).length).toBe(13); // blue moon year (two in May)
  });
});

describe("sun (NOAA equations)", () => {
  test("London, 21 June 2026: sunrise 04:43, sunset 21:21 BST", () => {
    const s = sunDay(Date.UTC(2026, 5, 21), 51.5072, -0.1276);
    expect(iso(s.rise! + 3600e3).slice(11)).toMatch(/^04:4[2-4]$/);
    expect(iso(s.set! + 3600e3).slice(11)).toMatch(/^21:2[0-2]$/);
  });
  test("Tromsø in June: midnight sun", () => {
    expect(sunDay(Date.UTC(2026, 5, 21), 69.65, 18.96).polar).toBe("day");
  });
});

describe("geodesy", () => {
  test("Vincenty: Flinders Peak to Buninyong (Vincenty 1975) 54,972.271 m", () => {
    const a = parseLatLon("-37 57 3.72030, 144 25 29.52440");
    const b = parseLatLon("-37 39 10.15610, 143 55 35.38390");
    expect(vincenty(a, b)!.m).toBeCloseTo(54972.271, 2);
  });
  test("UTM: 45° N on a central meridian is 4,982,950.4 m north", () => {
    const u = toUtm(45, 3);
    expect(u.zone).toBe(31);
    expect(u.e).toBeCloseTo(500000, 3);
    expect(u.n).toBeCloseTo(4982950.4, 0);
  });
  test("UTM round trip", () => {
    const u = toUtm(-33.8688, 151.2093);
    const [lat, lon] = fromUtm(u.zone, u.south, u.e, u.n);
    expect(lat).toBeCloseTo(-33.8688, 8);
    expect(lon).toBeCloseTo(151.2093, 8);
  });
});
