// @vitest-environment happy-dom
// The device tools' sums, fed with made-up sensor readings and GPS fixes (no phone needed).
import { describe, expect, it } from "vitest";
import { cardinal, cps, heading, metres, refreshRate, tilt, trip } from "../src/studios/device/math";
import { SOS } from "../src/studios/device/Flashlight";
import { rows } from "../src/studios/device/DeviceInfo";

describe("compass", () => {
  it("turns azimuth into a heading and a point", () => {
    expect([heading(0), heading(-90), heading(180), heading(-180), heading(359.6)]).toEqual([0, 270, 180, 180, 359.6]);
    expect([cardinal(0), cardinal(44), cardinal(-90), cardinal(350), cardinal(202)]).toEqual([
      "N",
      "NE",
      "W",
      "N",
      "S",
    ]);
  });
});

describe("level", () => {
  it("reads flat, tilted and on-edge phones", () => {
    const flat = tilt([0, 0, 9.81]);
    expect(flat.flat).toBe(true);
    expect([flat.x, flat.y]).toEqual([0, 0]);
    const s = Math.sin((3 * Math.PI) / 180);
    const right = tilt([9.81 * s, 0, 9.81 * Math.cos((3 * Math.PI) / 180)]);
    expect(right.x).toBeCloseTo(3, 6);
    const edge = tilt([9.81 * Math.sin((10 * Math.PI) / 180), 9.81 * Math.cos((10 * Math.PI) / 180), 0.2]);
    expect(edge.flat).toBe(false);
    expect(edge.edge).toBeCloseTo(10, 6);
    // Face down reads the same tilt as face up.
    expect(tilt([0, 0, -9.81]).flat).toBe(true);
  });
});

describe("speedometer", () => {
  it("measures distance and leaves out bad fixes and jumps", () => {
    expect(metres({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })).toBeCloseTo(111195, -1);
    const base = { speed: 10, accuracy: 5 };
    const fixes = [
      { lat: 18.5, lon: 73.8, time: 0, ...base },
      { lat: 18.5009, lon: 73.8, time: 10_000, ...base, speed: 12 },
      { lat: 18.6, lon: 73.8, time: 11_000, ...base }, // 11 km in a second: a GPS jump
      { lat: 18.5018, lon: 73.8, time: 20_000, ...base, accuracy: 80 }, // too vague
      { lat: 18.5018, lon: 73.8, time: 30_000, ...base },
    ];
    const t = trip(fixes);
    expect(t.dist).toBeCloseTo(200, -1);
    expect(t.max).toBe(12);
    expect(t.secs).toBe(30);
    expect(trip([]).avg).toBe(0);
  });
});

describe("timing tools", () => {
  it("counts clicks a second and snaps the refresh rate", () => {
    expect(cps(35, 5000)).toBe(7);
    expect(cps(3, 0)).toBe(0);
    const at = (hz: number, n: number, jitter = 0) =>
      Array.from({ length: n }, (_, i) => i * (1000 / hz) + (i % 2 ? jitter : 0));
    expect(refreshRate(at(120, 360, 0.1))!.hz).toBe(120);
    expect(refreshRate(at(60, 180))!.hz).toBe(60);
    const r = refreshRate([...at(90, 100), 100 * (1000 / 90) + 40]);
    expect(r!.hz).toBe(90);
    expect(r!.dropped).toBe(1);
    expect(refreshRate([0, 16])).toBeNull();
  });
  it("flashes SOS as 3 short, 3 long, 3 short", () => {
    const on = SOS.filter((_, i) => i % 2 === 0);
    expect(on).toEqual([220, 220, 220, 660, 660, 660, 220, 220, 220]);
    expect(SOS.at(-1)).toBe(7 * 220);
  });
  it("lays out device facts", () => {
    const g = rows(
      {
        maker: "Acme",
        model: "P1",
        device: "p1",
        android: "15",
        sdk: 35,
        patch: "2026-11-01",
        abis: "arm64-v8a",
        cores: 8,
        uptimeMs: 90_061_000,
        ramFree: 2 * 1024 ** 3,
        ramTotal: 8 * 1024 ** 3,
        storageFree: 64 * 1024 ** 3,
        storageTotal: 128 * 1024 ** 3,
        screenW: 1080,
        screenH: 2400,
        dpi: 420,
        xdpi: 401.5,
        ydpi: 402,
        refresh: 120,
        refreshModes: "60,120",
        battery: 81,
        status: "Charging",
        plug: "USB",
        health: "Good",
        tempC: 31.2,
        voltageMv: 4123,
        technology: "Li-ion",
      },
      { Language: "en-IN" },
    );
    const flat = Object.fromEntries(g.flatMap(([, l]) => l));
    expect(flat.RAM).toBe("2.0 GB free of 8.0 GB");
    expect(flat["Up for"]).toBe("1 d 1 h 1 min");
    expect(flat.Voltage).toBe("4.12 V");
    expect(flat["Refresh rate"]).toBe("120 Hz now · supports 60, 120 Hz");
    expect(rows(null, { a: 1 })).toEqual([["This app's view", [["a", "1"]]]]);
  });
});
