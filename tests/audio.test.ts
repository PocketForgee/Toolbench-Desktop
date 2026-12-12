import { expect, test } from "vitest";
import { encodeWav, noiseSamples, tapBpm, toneSamples } from "../src/studios/audio/dsp";

test("a 440 Hz sine crosses zero 880 times a second", () => {
  const s = toneSamples(440, "sine", 1, 0.5, 44100);
  let z = 0;
  for (let i = 1; i < s.length; i++) if (s[i - 1]! < 0 !== s[i]! < 0) z++;
  expect(Math.abs(z - 880)).toBeLessThanOrEqual(2);
  expect(Math.max(...s)).toBeLessThanOrEqual(0.5);
  expect(s[0]).toBe(0);
});

test("noise stays in range and loops without a step", () => {
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (const k of ["white", "pink", "brown"] as const) {
    const s = noiseSamples(k, 44100, rnd);
    expect(s.every((x) => x >= -1 && x <= 1)).toBe(true);
    expect(Math.abs(s[s.length - 1]! - s[0]!)).toBeLessThan(1e-6);
    const rms = Math.sqrt(s.reduce((a, x) => a + x * x, 0) / s.length);
    expect(rms).toBeGreaterThan(0.02);
  }
});

test("WAV header", () => {
  const w = encodeWav(new Float32Array([0, 1, -1]), 8000);
  const v = new DataView(w.buffer);
  expect(String.fromCharCode(...w.slice(0, 4))).toBe("RIFF");
  expect(v.getUint32(24, true)).toBe(8000);
  expect(v.getUint32(40, true)).toBe(6);
  expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true)]).toEqual([0, 32767, -32767]);
});

test("tap tempo", () => {
  expect(tapBpm([0, 500, 1000, 1500])).toBe(120);
  expect(tapBpm([0, 500, 1010, 1500, 2000])).toBe(120);
  expect(tapBpm([0])).toBeNull();
  expect(tapBpm([0, 5000, 5600])).toBe(100);
});
