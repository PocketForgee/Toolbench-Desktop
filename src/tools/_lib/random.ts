// Randomness for every generator: crypto.getRandomValues only, never Math.random.

/** Unbiased index in [0, n): rejection sampling over 32-bit values. */
export function randomIndex(n: number) {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0]! >= limit);
  return buf[0]! % n;
}

export const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

/** n characters drawn uniformly from the alphabet (iterated by code point). */
export function randomString(alphabet: string, n: number) {
  const chars = [...alphabet];
  let out = "";
  for (let i = 0; i < n; i++) out += chars[randomIndex(chars.length)]!;
  return out;
}

export function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** A number option as a whole number in [min, max]; anything unusable becomes the fallback. */
export function int(v: unknown, min: number, max: number, fallback: number) {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

/** How many results to make: the "count" option, 1–100. */
export const count = (v: unknown) => int(v, 1, 100, 1);

/** Bits of entropy in n independent picks from k choices. */
export const bits = (n: number, k: number) => Math.floor(n * Math.log2(k));
