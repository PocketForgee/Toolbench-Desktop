import type { ToolDef } from "../../core/types";
import { count, int, randomString } from "../_lib/random";

const ALPHABETS = {
  url: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-",
  alnum: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  lower: "abcdefghijklmnopqrstuvwxyz0123456789",
  // No 0/O, 1/l/I: safe to read aloud or type.
  plain: "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz",
  hex: "0123456789abcdef",
};
type Opt = { size: number; alphabet: keyof typeof ALPHABETS; count: number };

const def: ToolDef<null, string, Opt> = {
  id: "nano-id-generator",
  name: "Nano ID Generator",
  category: "Developer",
  template: "generator",
  keywords: ["nanoid", "nano id", "short id", "url-safe id", "random id", "unique"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Short random ids, safe in URLs. The default 21 characters are as unlikely to repeat as a UUID.",
  options: {
    defaults: { size: 21, alphabet: "url", count: 1 },
    fields: [
      { key: "size", label: "Length", type: "slider", min: 4, max: 64, ends: ["4", "64"] },
      {
        key: "alphabet",
        label: "Characters",
        type: "select",
        choices: [
          ["url", "A–Z a–z 0–9 _ - (URL-safe)"],
          ["alnum", "A–Z a–z 0–9"],
          ["lower", "a–z 0–9"],
          ["plain", "No look-alikes"],
          ["hex", "Hex 0–9 a–f"],
        ],
      },
      { key: "count", label: "How many", type: "slider", min: 1, max: 100, ends: ["1", "100"] },
    ],
  },
  async run(_, o) {
    const a = Object.hasOwn(ALPHABETS, o.alphabet) ? ALPHABETS[o.alphabet] : ALPHABETS.url;
    const n = int(o.size, 4, 64, 21);
    return Array.from({ length: count(o.count) }, () => randomString(a, n)).join("\n");
  },
  examples: [
    { name: "default", input: null, expect: (s) => /^[A-Za-z0-9_-]{21}$/.test(s) },
    {
      name: "edge: 8 hex characters, 50 of them",
      input: null,
      opts: { size: 8, alphabet: "hex", count: 50 },
      expect: (s) => s.split("\n").length === 50 && s.split("\n").every((x) => /^[0-9a-f]{8}$/.test(x)),
    },
    {
      name: "edge: an out-of-range length is clamped",
      input: null,
      opts: { size: 500, alphabet: "plain" },
      expect: (s) => s.length === 64 && !/[01OIl]/.test(s),
    },
  ],
};
export default def;
