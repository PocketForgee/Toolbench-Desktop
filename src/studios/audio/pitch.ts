// Pure maths for the live audio studios: level, pitch (YIN) and note names.

/** RMS level in dBFS (0 = full scale); −Infinity for silence. */
export function dbfs(buf: Float32Array) {
  let s = 0;
  for (const x of buf) s += x * x;
  return 10 * Math.log10(s / buf.length);
}

/**
 * Pitch by YIN (de Cheveigné & Kawahara 2002): the cumulative mean normalised difference
 * function's first dip under `threshold`, refined by parabolic interpolation. Null if no clear pitch.
 */
export function yin(buf: Float32Array, rate: number, threshold = 0.12, minHz = 50, maxHz = 1500): number | null {
  const half = Math.floor(buf.length / 2);
  const maxLag = Math.min(half - 1, Math.floor(rate / minHz));
  const minLag = Math.max(2, Math.floor(rate / maxHz));
  const d = new Float32Array(maxLag + 1);
  for (let lag = 1; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i < half; i++) {
      const x = buf[i]! - buf[i + lag]!;
      s += x * x;
    }
    d[lag] = s;
  }
  let run = 0;
  d[0] = 1;
  for (let lag = 1; lag <= maxLag; lag++) {
    run += d[lag]!;
    d[lag] = run ? (d[lag]! * lag) / run : 1;
  }
  let lag = -1;
  for (let t = minLag; t < maxLag; t++) {
    if (d[t]! < threshold) {
      while (t + 1 < maxLag && d[t + 1]! < d[t]!) t++;
      lag = t;
      break;
    }
  }
  if (lag < 0) return null;
  const [a, b, c] = [d[lag - 1]!, d[lag]!, d[lag + 1]!];
  const den = a - 2 * b + c;
  const shift = den ? (a - c) / (2 * den) : 0;
  return rate / (lag + Math.max(-1, Math.min(1, shift)));
}

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** The nearest note to `hz` and how far off it is in cents (−50…+50), for an A4 of `a4` Hz. */
export function noteOf(hz: number, a4 = 440) {
  const n = 12 * Math.log2(hz / a4) + 69;
  const midi = Math.round(n);
  return {
    name: NAMES[((midi % 12) + 12) % 12]!,
    octave: Math.floor(midi / 12) - 1,
    cents: Math.round((n - midi) * 100),
    midi,
    target: a4 * 2 ** ((midi - 69) / 12),
  };
}

/** Frequency of a MIDI note. */
export const midiHz = (m: number, a4 = 440) => a4 * 2 ** ((m - 69) / 12);
