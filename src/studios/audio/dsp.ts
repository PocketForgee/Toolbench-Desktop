// Pure sound helpers for the audio studios: sample generators, a WAV encoder and tap tempo. Tested in tests/audio.test.ts.

export type Wave = "sine" | "square" | "triangle" | "sawtooth";

/** `secs` of a tone at `freq` Hz, peak `vol` (0–1), with 5 ms fades so it starts and ends without a click. */
export function toneSamples(freq: number, wave: Wave, secs: number, vol: number, rate = 44100) {
  const n = Math.round(secs * rate);
  const out = new Float32Array(n);
  const fade = Math.min(n / 2, rate * 0.005);
  for (let i = 0; i < n; i++) {
    const ph = (i * freq) / rate;
    const f = ph - Math.floor(ph);
    const v =
      wave === "sine"
        ? Math.sin(2 * Math.PI * ph)
        : wave === "square"
          ? f < 0.5
            ? 1
            : -1
          : wave === "triangle"
            ? 1 - 4 * Math.abs(f - 0.5)
            : 2 * f - 1;
    out[i] = v * vol * Math.min(1, i / fade, (n - 1 - i) / fade);
  }
  return out;
}

export type Noise = "white" | "pink" | "brown";

/** Noise with ends that meet, so it loops without a click. Pink: Paul Kellet's filter; brown: leaky integrated white. */
export function noiseSamples(kind: Noise, n: number, rnd: () => number = Math.random) {
  const out = new Float32Array(n);
  let [b0, b1, b2, b3, b4, b5, b6, last] = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const w = rnd() * 2 - 1;
    if (kind === "white") out[i] = w * 0.5;
    else if (kind === "pink") {
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    } else {
      last = (last + 0.02 * w) / 1.02;
      out[i] = last * 3.5;
    }
  }
  // Tilt so the last sample meets the first: removes the step that would click at the loop point.
  const step = out[n - 1]! - out[0]!;
  for (let i = 0; i < n; i++) out[i] = Math.max(-1, Math.min(1, out[i]! - (step * i) / Math.max(1, n - 1)));
  return out;
}

/** 16-bit PCM WAV; for stereo, `samples` interleaves left and right. */
export function encodeWav(samples: Float32Array, rate = 44100, channels = 1) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, channels, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2 * channels, true);
  v.setUint16(32, 2 * channels, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true));
  return new Uint8Array(buf);
}

/** Beats per minute from tap times in ms: the median gap of the last 8 taps, ignoring a pause over 2 s. */
export function tapBpm(times: number[]) {
  const gaps = times
    .slice(-8)
    .map((t, i, a) => (i ? t - a[i - 1]! : 0))
    .slice(1)
    .filter((g) => g > 100 && g < 2000)
    .sort((a, b) => a - b);
  if (!gaps.length) return null;
  const mid =
    gaps.length % 2 ? gaps[(gaps.length - 1) / 2]! : (gaps[gaps.length / 2 - 1]! + gaps[gaps.length / 2]!) / 2;
  return Math.round(60000 / mid);
}

let ctx: AudioContext | null = null;
/** One shared AudioContext, created on first use (after a tap, as browsers require). */
export function audio() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** A linear or logarithmic sine sweep from `f0` to `f1` Hz, with 10 ms ramps so it starts and ends without clicks. */
export function sweepSamples(f0: number, f1: number, secs: number, log: boolean, vol: number, rate = 44100) {
  const n = Math.round(secs * rate);
  const out = new Float32Array(n);
  const k = Math.log(f1 / f0);
  const ramp = Math.round(rate * 0.01);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    // Phase is the integral of the instantaneous frequency.
    const ph = log
      ? (2 * Math.PI * f0 * secs * (Math.exp((t / secs) * k) - 1)) / k
      : 2 * Math.PI * (f0 * t + ((f1 - f0) * t * t) / (2 * secs));
    out[i] = vol * Math.sin(ph) * Math.min(1, i / ramp, (n - 1 - i) / ramp);
  }
  return out;
}

/** Interleaved stereo: `base − beat/2` Hz left, `base + beat/2` Hz right, so the ears hear `beat` Hz. */
export function binauralSamples(base: number, beat: number, secs: number, vol: number, rate = 44100) {
  const n = Math.round(secs * rate);
  const out = new Float32Array(n * 2);
  const ramp = Math.round(rate * 0.5);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const env = vol * Math.min(1, i / ramp, (n - 1 - i) / ramp);
    out[2 * i] = env * Math.sin(2 * Math.PI * (base - beat / 2) * t);
    out[2 * i + 1] = env * Math.sin(2 * Math.PI * (base + beat / 2) * t);
  }
  return out;
}

/** Telephone keypad frequencies (ITU-T Q.23): [low, high] Hz. */
export const DTMF: Record<string, [number, number]> = {
  "1": [697, 1209],
  "2": [697, 1336],
  "3": [697, 1477],
  A: [697, 1633],
  "4": [770, 1209],
  "5": [770, 1336],
  "6": [770, 1477],
  B: [770, 1633],
  "7": [852, 1209],
  "8": [852, 1336],
  "9": [852, 1477],
  C: [852, 1633],
  "*": [941, 1209],
  "0": [941, 1336],
  "#": [941, 1477],
  D: [941, 1633],
};

/** Each key `tone` ms, then `gap` ms silence; "," is a 500 ms pause. Unknown characters are skipped. */
export function dtmfSamples(keys: string, tone = 100, gap = 80, vol = 0.5, rate = 44100) {
  const parts: number[] = [];
  const silence = (ms: number) => parts.push(...new Array<number>(Math.round((rate * ms) / 1000)).fill(0));
  for (const k of keys.toUpperCase()) {
    if (k === ",") {
      silence(500);
      continue;
    }
    const f = DTMF[k];
    if (!f) continue;
    const n = Math.round((rate * tone) / 1000);
    const ramp = Math.round(rate * 0.003);
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      parts.push(
        (vol / 2) *
          (Math.sin(2 * Math.PI * f[0] * t) + Math.sin(2 * Math.PI * f[1] * t)) *
          Math.min(1, i / ramp, (n - 1 - i) / ramp),
      );
    }
    silence(gap);
  }
  return Float32Array.from(parts);
}
