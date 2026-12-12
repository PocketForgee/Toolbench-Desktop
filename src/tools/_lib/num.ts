// Shared maths for the everyday-number tools: lists, exact integers (BigInt), primes, words, Roman numerals.
import { ToolError } from "../../core/types";

/** Numbers from free text: "3, 4.5; 7\n−2". Commas only split; a decimal comma would be ambiguous here. */
export function parseList(text: unknown, min = 1): number[] {
  const parts = String(text ?? "")
    .replace(/−/g, "-")
    .split(/[\s,;]+/)
    .filter(Boolean);
  const nums = parts.map(Number);
  const bad = parts.find((_, i) => !Number.isFinite(nums[i]!));
  if (bad !== undefined) throw new ToolError(`"${bad.slice(0, 20)}" isn't a number.`);
  if (nums.length < min)
    throw new ToolError(min === 1 ? "Enter some numbers, like 4, 8, 15." : `Enter at least ${min} numbers.`);
  return nums;
}

/** A whole number from text or a number, as BigInt; up to `maxDigits` digits. */
export function bigInt(v: unknown, what = "a whole number", maxDigits = 400): bigint {
  const s = String(v ?? "")
    .replace(/[\s,_]/g, "")
    .replace(/−/g, "-");
  if (!/^-?\d+$/.test(s)) throw new ToolError(`Enter ${what}, like 360.`);
  if (s.replace("-", "").length > maxDigits) throw new ToolError(`Enter at most ${maxDigits} digits.`);
  return BigInt(s);
}

export const babs = (a: bigint) => (a < 0n ? -a : a);
export function gcd(a: bigint, b: bigint): bigint {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

function modPow(b: bigint, e: bigint, m: bigint) {
  let r = 1n;
  b %= m;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r;
}

/** Miller–Rabin with the first 13 primes as bases: deterministic below 3.3 × 10²⁴ (Sorenson & Webster 2015). */
export function isPrime(n: bigint): boolean {
  if (n < 2n) return false;
  const small = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n];
  for (const p of small) if (n % p === 0n) return n === p;
  let d = n - 1n;
  let s = 0;
  while (!(d & 1n)) {
    d >>= 1n;
    s++;
  }
  for (const a of small) {
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    let comp = true;
    for (let i = 1; i < s && comp; i++) {
      x = (x * x) % n;
      if (x === n - 1n) comp = false;
    }
    if (comp) return false;
  }
  return true;
}

/** Prime factors by trial division up to 10⁷, then Pollard's rho. Returns [prime, power] pairs. */
export function factorize(n: bigint): [bigint, number][] {
  const out = new Map<bigint, number>();
  const add = (p: bigint) => out.set(p, (out.get(p) ?? 0) + 1);
  n = babs(n);
  for (const p of [2n, 3n, 5n])
    while (n % p === 0n && n > 1n) {
      add(p);
      n /= p;
    }
  for (let p = 7n, i = 0; p * p <= n && p < 10_000_000n; p += [4n, 2n, 4n, 2n, 4n, 6n, 2n, 6n][i++ % 8]!)
    while (n % p === 0n) {
      add(p);
      n /= p;
    }
  const rho = (m: bigint): bigint => {
    if (m % 2n === 0n) return 2n;
    for (let c = 1n; ; c++) {
      let x = 2n;
      let y = 2n;
      let d = 1n;
      const f = (v: bigint) => (v * v + c) % m;
      while (d === 1n) {
        x = f(x);
        y = f(f(y));
        d = gcd(x - y, m);
      }
      if (d !== m) return d;
    }
  };
  const split = (m: bigint) => {
    if (m === 1n) return;
    if (isPrime(m)) return add(m);
    const d = rho(m);
    split(d);
    split(m / d);
  };
  split(n);
  return [...out].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

const ONES =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS = "  twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
function under1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const rest = r < 20 ? ONES[r]! : TENS[Math.floor(r / 10)]! + (r % 10 ? "-" + ONES[r % 10] : "");
  return h ? `${ONES[h]} hundred${r ? " " + rest : ""}` : rest;
}
const SHORT = [
  "",
  "thousand",
  "million",
  "billion",
  "trillion",
  "quadrillion",
  "quintillion",
  "sextillion",
  "septillion",
  "octillion",
  "nonillion",
  "decillion",
];

/** Whole number to English words. Indian system: thousand, lakh, crore (then crore repeats: 1 lakh crore). */
export function words(n: bigint, indian = false): string {
  if (n < 0n) return "minus " + words(-n, indian);
  if (n < 1000n) return under1000(Number(n));
  if (indian) {
    const parts: string[] = [];
    const crore = n / 10_000_000n;
    let r = n % 10_000_000n;
    if (crore) parts.push(`${words(crore, true)} crore`);
    const lakh = r / 100_000n;
    r %= 100_000n;
    if (lakh) parts.push(`${under1000(Number(lakh))} lakh`);
    const th = r / 1000n;
    r %= 1000n;
    if (th) parts.push(`${under1000(Number(th))} thousand`);
    if (r) parts.push(under1000(Number(r)));
    return parts.join(" ");
  }
  const parts: string[] = [];
  for (let i = 0; n > 0n; i++, n /= 1000n) {
    const chunk = Number(n % 1000n);
    if (!chunk) continue;
    if (i >= SHORT.length) throw new ToolError("That number is too large to say in words.");
    parts.unshift(under1000(chunk) + (SHORT[i] ? " " + SHORT[i] : ""));
  }
  return parts.join(" ");
}

const ROMAN: [number, string][] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];
export function toRoman(n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 3999) throw new ToolError("Roman numerals here run from 1 to 3999.");
  let s = "";
  for (const [v, r] of ROMAN)
    while (n >= v) {
      s += r;
      n -= v;
    }
  return s;
}
/** Strict: only the standard (subtractive) form is accepted, so "IIII" or "IC" is refused. */
export function fromRoman(s: string) {
  const t = s.trim().toUpperCase();
  if (!/^[MDCLXVI]+$/.test(t)) throw new ToolError("Use the letters I, V, X, L, C, D and M.");
  let n = 0;
  for (let i = 0; i < t.length; i++) {
    const v = ROMAN.find(([, r]) => r === t[i])![0];
    const next = i + 1 < t.length ? ROMAN.find(([, r]) => r === t[i + 1])![0] : 0;
    n += v < next ? -v : v;
  }
  if (n < 1 || n > 3999 || toRoman(n) !== t)
    throw new ToolError(
      `"${t}" isn't a standard numeral${n >= 1 && n <= 3999 ? `; ${n} is written ${toRoman(n)}` : ""}.`,
    );
  return n;
}
