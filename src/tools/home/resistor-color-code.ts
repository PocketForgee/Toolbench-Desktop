import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { mode: string; bands: string; b1: string; b2: string; b3: string; mul: string; tol: string; value: string };

const DIGIT = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"];
const MULT: Record<string, number> = {
  ...Object.fromEntries(DIGIT.map((c, i) => [c, 10 ** i])),
  gold: 0.1,
  silver: 0.01,
};
const TOL: Record<string, string> = {
  brown: "±1%",
  red: "±2%",
  green: "±0.5%",
  blue: "±0.25%",
  violet: "±0.1%",
  grey: "±0.05%",
  gold: "±5%",
  silver: "±10%",
  none: "±20%",
};
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const pick = (cs: string[]) => cs.map((c) => [c, cap(c)] as [string, string]);
const ohm = (r: number) =>
  r >= 1e9
    ? `${+(r / 1e9).toPrecision(3)} GΩ`
    : r >= 1e6
      ? `${+(r / 1e6).toPrecision(3)} MΩ`
      : r >= 1000
        ? `${+(r / 1000).toPrecision(3)} kΩ`
        : `${+r.toPrecision(3)} Ω`;

/** "4.7k", "4k7", "2R2", "1M", "470" → ohms. */
export function parseOhms(s: string): number {
  const t = s.trim().replace(/\s|Ω|ohms?/gi, "");
  const m = /^(\d*)(?:[.,](\d+))?([rRkKmMgG]?)(\d*)$/.exec(t);
  if (!m || (!m[1] && !m[2] && !m[4])) throw new ToolError("Write a value like 470, 4.7k, 4k7, 2R2 or 1M.");
  if (m[2] && m[4]) throw new ToolError("Write a value like 470, 4.7k, 4k7, 2R2 or 1M.");
  const k = { "": 1, r: 1, k: 1e3, m: 1e6, g: 1e9 }[m[3]!.toLowerCase()]!;
  return Number(`${m[1] || "0"}.${m[2] || m[4] || "0"}`) * k;
}

// Value = significant digits × multiplier (IEC 60062). Cross-checks: brown-black-red-gold = 1 kΩ ±5%;
// yellow-violet-orange-gold = 47 kΩ; brown-black-black-brown-brown (5 bands) = 1 kΩ ±1%; 4.7k → yellow violet red.
const def = calc<Opt>({
  id: "resistor-color-code",
  name: "Resistor Color Code",
  category: "Home & DIY",
  keywords: [
    "resistor color code",
    "resistor colour code",
    "resistor bands",
    "resistor value",
    "4 band resistor",
    "5 band resistor",
  ],
  about: "Read a 4- or 5-band resistor from its colours, or find the colours for a value like 4.7k (IEC 60062).",
  options: {
    defaults: {
      mode: "colours",
      bands: "4",
      b1: "brown",
      b2: "black",
      b3: "black",
      mul: "red",
      tol: "gold",
      value: "4.7k",
    },
    fields: [
      {
        key: "mode",
        label: "I have",
        type: "segmented",
        choices: [
          ["colours", "The colours"],
          ["value", "A value"],
        ],
      },
      {
        key: "bands",
        label: "Bands",
        type: "segmented",
        choices: [
          ["4", "4 bands"],
          ["5", "5 bands"],
        ],
      },
      { key: "b1", label: "1st band", type: "select", choices: pick(DIGIT.slice(1)), when: (o) => o.mode !== "value" },
      { key: "b2", label: "2nd band", type: "select", choices: pick(DIGIT), when: (o) => o.mode !== "value" },
      {
        key: "b3",
        label: "3rd band",
        type: "select",
        choices: pick(DIGIT),
        when: (o) => o.mode !== "value" && o.bands === "5",
      },
      {
        key: "mul",
        label: "Multiplier",
        type: "select",
        choices: pick(Object.keys(MULT)),
        when: (o) => o.mode !== "value",
      },
      {
        key: "tol",
        label: "Tolerance",
        type: "select",
        choices: pick(Object.keys(TOL)),
        when: (o) => o.mode !== "value",
      },
      { key: "value", label: "Value", type: "text", placeholder: "4.7k", when: (o) => o.mode === "value" },
    ],
  },
  async run(_, o) {
    const five = o.bands === "5";
    if (o.mode === "value") {
      const r = parseOhms(String(o.value ?? ""));
      if (r < 0.1 || r > 99.9e9) throw new ToolError("Values run from 0.1 Ω to 99.9 GΩ here.");
      const digits = five ? 3 : 2;
      let exp = Math.floor(Math.log10(r)) - (digits - 1);
      let sig = Math.round(r / 10 ** exp);
      if (sig >= 10 ** digits) {
        sig /= 10;
        exp += 1;
      }
      if (exp < -2 || exp > 9) throw new ToolError("That value has no colour code.");
      const ds = String(sig)
        .padStart(digits, "0")
        .split("")
        .map((d) => DIGIT[Number(d)]!);
      const mul = exp === -1 ? "gold" : exp === -2 ? "silver" : DIGIT[exp]!;
      const shown = sig * 10 ** exp;
      return {
        primary: { label: ohm(shown), value: [...ds, mul].map(cap).join(" · ") },
        rows: [
          ["Then tolerance", "Gold ±5% · Brown ±1%"],
          ...(Math.abs(shown - r) > r * 1e-9 ? [["Rounded to", ohm(shown)] as [string, string]] : []),
        ],
      };
    }
    const bs = [o.b1, o.b2, ...(five ? [o.b3] : [])].map((c) => DIGIT.indexOf(String(c)));
    if (bs.some((d) => d < 0) || bs[0] === 0 || !Object.hasOwn(MULT, o.mul) || !Object.hasOwn(TOL, o.tol))
      throw new ToolError("Pick a colour for every band.");
    const r = Number(bs.join("")) * MULT[o.mul]!;
    const tol = TOL[o.tol]!;
    const pctv = Number(tol.replace(/[±%]/g, "")) / 100;
    return {
      primary: { label: `${tol} tolerance`, value: ohm(r) },
      rows: [
        ["Exact", `${+r.toPrecision(6)} Ω`],
        ["Range", `${ohm(r * (1 - pctv))} – ${ohm(r * (1 + pctv))}`],
      ],
    };
  },
  examples: [
    {
      name: "brown black red gold",
      input: null,
      opts: { mul: "red" },
      expect: (o) => o.primary.value === "1 kΩ" && o.primary.label === "±5% tolerance",
    },
    {
      name: "yellow violet orange",
      input: null,
      opts: { b1: "yellow", b2: "violet", mul: "orange" },
      expect: (o) => o.primary.value === "47 kΩ",
    },
    {
      name: "5 bands: brown black black brown brown",
      input: null,
      opts: { bands: "5", mul: "brown", tol: "brown" },
      expect: (o) => o.primary.value === "1 kΩ" && row(o, "Range") === "990 Ω – 1.01 kΩ",
    },
    {
      name: "4.7k to colours",
      input: null,
      opts: { mode: "value" },
      expect: (o) => o.primary.value === "Yellow · Violet · Red",
    },
    {
      name: "edge: 2R2 uses gold",
      input: null,
      opts: { mode: "value", value: "2R2" },
      expect: (o) => o.primary.value === "Red · Red · Gold",
    },
    { name: "invalid: text value", input: null, opts: { mode: "value", value: "lots" }, error: "Write a value" },
  ],
});
export default def;
