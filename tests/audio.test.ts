import { describe, expect, it, test } from "vitest";
import {
  encodeWav,
  noiseSamples,
  tapBpm,
  toneSamples,
  sweepSamples,
  binauralSamples,
  dtmfSamples,
  DTMF,
} from "../src/studios/audio/dsp";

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

describe("sweep, binaural and DTMF synthesis", () => {
  const zeroCrossings = (x: Float32Array, from: number, to: number) => {
    let n = 0;
    for (let i = from + 1; i < to; i++) if (x[i - 1]! < 0 && x[i]! >= 0) n++;
    return n;
  };
  it("sweeps from start to end frequency", () => {
    const rate = 44100;
    for (const log of [false, true]) {
      const s = sweepSamples(100, 1000, 2, log, 0.5, rate);
      expect(s.length).toBe(2 * rate);
      // Over the first and last 0.1 s, the crossing rate is the frequency there.
      expect(zeroCrossings(s, 0, rate / 10) * 10).toBeLessThan(130);
      expect(zeroCrossings(s, s.length - rate / 10, s.length) * 10).toBeGreaterThan(900);
    }
  });
  it("puts beat/2 Hz either side of the base in left and right", () => {
    const s = binauralSamples(200, 10, 2, 0.5, 44100);
    const left = s.filter((_, i) => i % 2 === 0);
    const right = s.filter((_, i) => i % 2 === 1);
    expect(zeroCrossings(left, 22050, 66150)).toBeCloseTo(195, -1);
    expect(zeroCrossings(right, 22050, 66150)).toBeCloseTo(205, -1);
    const wav = encodeWav(s, 44100, 2);
    expect(new DataView(wav.buffer).getUint16(22, true)).toBe(2);
    expect(wav.length).toBe(44 + s.length * 2);
  });
  it("makes DTMF keys of the set length and skips unknown characters", () => {
    expect(dtmfSamples("1", 100, 80, 0.5, 8000).length).toBe(800 + 640);
    expect(dtmfSamples("1x2,", 100, 80, 0.5, 8000).length).toBe(2 * 1440 + 4000);
    expect(DTMF["5"]).toEqual([770, 1336]);
  });
});
