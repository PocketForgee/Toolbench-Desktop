import type { ToolDef } from "../../core/types";
import { count, int, randomString } from "../_lib/random";

type Opt = { length: number; avoidWeak: boolean; count: number };

/**
 * PINs people guess first: one digit repeated, a run up or down (1234, 9876), a pair
 * repeated (1212), a year from 1900 to 2099, and the top of published PIN-frequency lists.
 */
export function weakPin(p: string) {
  const d = [...p].map(Number);
  const step = d[1]! - d[0]!;
  if (Math.abs(step) <= 1 && d.every((x, i) => i === 0 || x - d[i - 1]! === step)) return true;
  if (p.length % 2 === 0 && p === p.slice(0, 2).repeat(p.length / 2)) return true;
  if (p.length === 4 && /^(19|20)\d\d$/.test(p)) return true;
  if (p.length === 6 && p.slice(0, 3) === p.slice(3)) return true;
  return [
    "1004",
    "2580",
    "0852",
    "1122",
    "6969",
    "1313",
    "4321",
    "123123",
    "112233",
    "159753",
    "147258",
    "696969",
  ].includes(p);
}

const def: ToolDef<null, string, Opt> = {
  id: "pin-generator",
  name: "PIN Generator",
  category: "Security",
  template: "generator",
  keywords: ["pin", "pin code", "random pin", "4 digit", "6 digit", "passcode"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Random PINs that skip the ones people guess first: 1234, 0000, 1212, years and the like.",
  options: {
    defaults: { length: 4, avoidWeak: true, count: 1 },
    fields: [
      { key: "length", label: "Digits", type: "slider", min: 4, max: 12, ends: ["4", "12"] },
      { key: "avoidWeak", label: "Skip easy-to-guess PINs", type: "toggle" },
      { key: "count", label: "How many", type: "slider", min: 1, max: 100, ends: ["1", "100"] },
    ],
  },
  async run(_, o) {
    const n = int(o.length, 4, 12, 4);
    return Array.from({ length: count(o.count) }, () => {
      let p: string;
      do p = randomString("0123456789", n);
      while (o.avoidWeak !== false && weakPin(p));
      return p;
    }).join("\n");
  },
  examples: [
    { name: "4 digits", input: null, expect: (s) => /^\d{4}$/.test(s) && !weakPin(s) },
    {
      name: "edge: 100 six-digit PINs, none weak",
      input: null,
      opts: { length: 6, count: 100 },
      expect: (s) => s.split("\n").every((p) => /^\d{6}$/.test(p) && !weakPin(p)),
    },
    {
      name: "edge: weak patterns are caught",
      input: null,
      opts: { length: 12 },
      expect: (s) =>
        /^\d{12}$/.test(s) && ["1234", "0000", "9876", "1212", "1987", "123123"].every(weakPin) && !weakPin("7294"),
    },
  ],
};
export default def;
