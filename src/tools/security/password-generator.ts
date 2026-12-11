import { ToolError, type ToolDef } from "../../core/types";

const SETS = {
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  symbols: "!#$%&()*+,-./:;<=>?@[]^_{|}~",
};
const LOOKALIKE = /[Il1O0o|]/g;

type Opt = { length: number; upper: boolean; lower: boolean; digits: boolean; symbols: boolean; plain: boolean };

/** Unbiased index in [0, n): rejection sampling over 32-bit values. */
function randomIndex(n: number) {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0]! >= limit);
  return buf[0]! % n;
}

export function generate(o: Opt) {
  if (!Number.isInteger(o.length) || o.length < 4 || o.length > 128) throw new ToolError("Length must be 4 to 128.");
  const pools = (Object.keys(SETS) as (keyof typeof SETS)[])
    .filter((k) => o[k])
    .map((k) => (o.plain ? SETS[k].replace(LOOKALIKE, "") : SETS[k]));
  if (!pools.length) throw new ToolError("Pick at least one kind of character.");
  const all = pools.join("");
  // One from each chosen kind, the rest from all, then shuffle (Fisher–Yates).
  const chars = pools.map((p) => p[randomIndex(p.length)]!);
  while (chars.length < o.length) chars.push(all[randomIndex(all.length)]!);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}

const def: ToolDef<null, string, Opt> = {
  id: "password-generator",
  name: "Password Generator",
  category: "Security",
  template: "generator",
  keywords: ["password", "passphrase", "random", "secure", "strong", "login"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Strong passwords with the rules a site asks for, made on this device.",
  options: {
    defaults: { length: 16, upper: true, lower: true, digits: true, symbols: true, plain: false },
    fields: [
      { key: "length", label: "Length", type: "slider", min: 8, max: 64, ends: ["8", "64"] },
      { key: "upper", label: "Capital letters", type: "toggle", hint: "A to Z" },
      { key: "lower", label: "Small letters", type: "toggle", hint: "a to z" },
      { key: "digits", label: "Numbers", type: "toggle", hint: "0 to 9" },
      { key: "symbols", label: "Symbols", type: "toggle", hint: "! # $ % & and more" },
      { key: "plain", label: "Avoid look-alikes", type: "toggle", hint: "No I, l, 1, O, 0 or o" },
    ],
  },
  async run(_, o) {
    return generate(o);
  },
  examples: [
    {
      name: "default: 16 characters with every kind",
      input: null,
      expect: (p) => p.length === 16 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p),
    },
    {
      name: "edge: digits only, 8 long",
      input: null,
      opts: { length: 8, upper: false, lower: false, symbols: false },
      expect: (p) => /^\d{8}$/.test(p),
    },
    {
      name: "edge: no look-alikes",
      input: null,
      opts: { length: 64, plain: true },
      expect: (p) => !/[Il1O0o|]/.test(p),
    },
    {
      name: "invalid: nothing chosen",
      input: null,
      opts: { upper: false, lower: false, digits: false, symbols: false },
      error: "at least one",
    },
  ],
};
export default def;
