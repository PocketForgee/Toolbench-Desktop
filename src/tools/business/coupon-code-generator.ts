import { ToolError, type ToolDef } from "../../core/types";
import { randomString } from "../_lib/random";

type Opt = { count: number; length: number; prefix: string; group: number; chars: string };

// No 0/O, 1/I/L or 5/S: codes are read aloud and typed from print.
const SETS: Record<string, string> = {
  clear: "2346789ABCDEFGHJKMNPQRTUVWXYZ",
  letters: "ABCDEFGHJKMNPQRTUVWXYZ",
  digits: "0123456789",
};

const def: ToolDef<null, string, Opt> = {
  id: "coupon-code-generator",
  name: "Coupon Code Generator",
  category: "Business",
  template: "generator",
  keywords: ["coupon code generator", "discount codes", "promo codes", "voucher codes", "unique codes bulk"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Unique coupon or voucher codes in bulk, with an optional prefix like DIWALI- and dashes every few characters. By default codes skip characters people mix up (0 and O, 1 and I). One code per line, ready to paste into a shop or a spreadsheet.",
  options: {
    defaults: { count: 20, length: 8, prefix: "SAVE-", group: 4, chars: "clear" },
    fields: [
      { key: "count", label: "How many", type: "number", min: 1, max: 10000, step: 1 },
      { key: "length", label: "Length (without prefix)", type: "number", min: 4, max: 32, step: 1 },
      { key: "prefix", label: "Prefix", type: "text" },
      { key: "group", label: "Dash every (0 for none)", type: "number", min: 0, max: 16, step: 1 },
      {
        key: "chars",
        label: "Characters",
        type: "segmented",
        choices: [
          ["clear", "Easy to read"],
          ["letters", "Letters"],
          ["digits", "Digits"],
        ],
      },
    ],
  },
  save: { name: "coupon-codes.txt", mime: "text/plain" },
  async run(_, o) {
    const n = Math.round(Number(o.count));
    const len = Math.round(Number(o.length));
    const g = Math.round(Number(o.group ?? 0));
    if (!(n >= 1 && n <= 10000)) throw new ToolError("Make between 1 and 10,000 codes.");
    if (!(len >= 4 && len <= 32)) throw new ToolError("Codes are 4 to 32 characters long.");
    if (!(g >= 0 && g <= 16)) throw new ToolError("Dash every 0 to 16 characters.");
    const set = Object.hasOwn(SETS, String(o.chars)) ? SETS[String(o.chars)]! : SETS.clear!;
    if (n > set.length ** len / 1000) throw new ToolError("Too many codes for that length; make them longer.");
    const prefix = String(o.prefix ?? "")
      .trim()
      .toUpperCase();
    const seen = new Set<string>();
    while (seen.size < n) {
      const raw = randomString(set, len);
      seen.add(prefix + (g ? raw.match(new RegExp(`.{1,${g}}`, "g"))!.join("-") : raw));
    }
    return [...seen].join("\n");
  },
  examples: [
    {
      name: "20 codes with a prefix",
      input: null,
      expect: (s) =>
        s.split("\n").length === 20 &&
        s.split("\n").every((c) => /^SAVE-[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(c)) &&
        !/[01OIL5S]/.test(s.replace(/SAVE-/g, "")),
    },
    {
      name: "digits only, no dashes",
      input: null,
      opts: { chars: "digits", group: 0, prefix: "", count: 5, length: 6 },
      expect: (s) => s.split("\n").every((c) => /^\d{6}$/.test(c)),
    },
    {
      name: "edge: all unique",
      input: null,
      opts: { count: 2000, length: 6, group: 0 },
      expect: (s) => new Set(s.split("\n")).size === 2000,
    },
    {
      name: "invalid: too many for the length",
      input: null,
      opts: { chars: "digits", length: 4, count: 100 },
      error: "longer",
    },
  ],
};
export default def;
