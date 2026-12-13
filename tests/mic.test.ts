import { describe, expect, it } from "vitest";
import { dbfs, noteOf, yin } from "../src/studios/audio/pitch";

const tone = (hz: number, rate = 48000, n = 4096, harmonics = false) =>
  Float32Array.from({ length: n }, (_, i) => {
    const t = i / rate;
    return (
      0.5 * Math.sin(2 * Math.PI * hz * t) +
      (harmonics ? 0.3 * Math.sin(4 * Math.PI * hz * t) + 0.2 * Math.sin(6 * Math.PI * hz * t) : 0)
    );
  });

describe("mic helpers", () => {
  it("finds pitch with YIN within a few cents", () => {
    for (const hz of [82.41, 110, 146.83, 196, 246.94, 329.63, 440, 880]) {
      const f = yin(tone(hz, 48000, 4096, true), 48000)!;
      expect(Math.abs(1200 * Math.log2(f / hz))).toBeLessThan(5);
    }
    expect(yin(new Float32Array(4096), 48000)).toBeNull();
  });
  it("names notes and cents", () => {
    expect(noteOf(440)).toMatchObject({ name: "A", octave: 4, cents: 0 });
    expect(noteOf(82.41)).toMatchObject({ name: "E", octave: 2 });
    expect(noteOf(445).cents).toBe(20);
    expect(noteOf(432, 432)).toMatchObject({ name: "A", cents: 0 });
  });
  it("measures level in dBFS", () => {
    expect(dbfs(Float32Array.from({ length: 1000 }, () => 1))).toBeCloseTo(0, 5);
    expect(dbfs(tone(1000, 48000, 48000))).toBeCloseTo(-9.03, 1);
    expect(dbfs(new Float32Array(10))).toBe(-Infinity);
  });
});
