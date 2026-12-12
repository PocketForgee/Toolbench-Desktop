import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { value: string; round: number };

/** A decimal kept as text: value = d₁.d₂d₃… × 10^exp, `digits` the significant ones. */
export type Dec = { neg: boolean; digits: string; exp: number; sig: number; vague: number; zero: boolean };

const SUP: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁻": "-",
  "⁺": "+",
};
const TO_SUP = Object.fromEntries(Object.entries(SUP).map(([k, v]) => [v, k]));
export const sup = (n: number) => [...String(n)].map((c) => TO_SUP[c] ?? c).join("");

/** Reads 0.004500, 1,200, 1.20e3, 6.022 × 10^23, 6.022×10²³. Trailing zeros of a whole number without a point are
 * ambiguous: counted as not significant, with `vague` saying how many might be. */
export function parseDec(src: unknown): Dec {
  let s = String(src ?? "")
    .trim()
    .replace(/[\s,_]/g, "")
    .replace(/−/g, "-");
  s = s.replace(/(?:[×xX*·]10)([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+)$/, (_, e: string) => "e" + [...e].map((c) => SUP[c]).join(""));
  s = s.replace(/(?:[×xX*·]10\^|[eE])\(?([+-]?\d+)\)?$/, "e$1");
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/.exec(s);
  if (!m || !(m[2] || m[3])) throw new ToolError("That isn't a number: try 0.004500, 1.20e3 or 6.022 × 10^23.");
  const [, sign, int = "", frac = "", e = "0"] = m;
  if (int.length + frac.length > 1000 || Math.abs(+e) > 100000) throw new ToolError("That number is too long.");
  const all = int + frac;
  const first = all.search(/[1-9]/);
  if (first < 0) return { neg: false, digits: "0", exp: 0, sig: Math.max(1, frac.length), vague: 0, zero: true };
  let end = all.length;
  let vague = 0;
  if (!s.includes(".")) {
    end = all.replace(/0+$/, "").length;
    vague = all.length - end;
  }
  return {
    neg: sign === "-",
    digits: all.slice(first, end),
    exp: int.length - first - 1 + +e,
    sig: end - first,
    vague,
    zero: false,
  };
}

/** Round half up to n significant digits (pads with zeros if n is more than there are). */
export function roundDec(d: Dec, n: number): Dec {
  if (d.zero) return { ...d, sig: n };
  if (n >= d.digits.length) return { ...d, digits: d.digits.padEnd(n, "0"), sig: n, vague: 0 };
  let head = d.digits.slice(0, n);
  let exp = d.exp;
  if (d.digits[n]! >= "5") {
    const up = (BigInt(head) + 1n).toString();
    if (up.length > n) {
      exp++;
      head = up.slice(0, n);
    } else head = up;
  }
  return { ...d, digits: head, exp, sig: n, vague: 0 };
}

const minus = (d: Dec) => (d.neg ? "−" : "");
/** 4.50 × 10⁻³ */
export const sci = (d: Dec) =>
  `${minus(d)}${d.digits[0]}${d.digits.length > 1 ? "." + d.digits.slice(1) : ""} × 10${sup(d.exp)}`;
/** 4.50e-3 */
export const eNote = (d: Dec) =>
  `${d.neg ? "-" : ""}${d.digits[0]}${d.digits.length > 1 ? "." + d.digits.slice(1) : ""}e${d.exp}`;
/** 0.00450, 1200., 12.5 (a trailing point marks zeros that count). */
export function plain(d: Dec, group = false) {
  if (d.zero) return d.sig > 1 ? "0." + "0".repeat(d.sig - 1) : "0";
  if (Math.abs(d.exp) > 120) return "(too long to write out)";
  let int: string;
  let frac = "";
  if (d.exp < 0) [int, frac] = ["0", "0".repeat(-d.exp - 1) + d.digits];
  else if (d.exp >= d.digits.length - 1) int = d.digits + "0".repeat(d.exp - d.digits.length + 1);
  else [int, frac] = [d.digits.slice(0, d.exp + 1), d.digits.slice(d.exp + 1)];
  const dot = !frac && d.digits.length - 1 >= d.exp && /0$/.test(int) && d.vague === 0 ? "." : "";
  if (group) int = int.replace(/\B(?=(\d{3})+$)/g, ",");
  return `${minus(d)}${int}${frac ? "." + frac : dot}`;
}

// School rules: non-zero digits count; zeros between them count; leading zeros never; trailing zeros only after a
// decimal point. Checks: 0.004500 → 4; 1200 → 2 (2 to 4); 1200. → 4; 9.996 to 3 → 10.0.
const def = calc<Opt>({
  id: "significant-figures-calculator",
  name: "Significant Figures Calculator",
  category: "Math",
  keywords: [
    "significant figures",
    "sig figs counter",
    "round to significant figures",
    "sig fig calculator",
    "significant digits",
    "precision rounding",
  ],
  about:
    "Count the significant figures in a number by the school rules, see which digits count, and round it to any number of significant figures, in standard and scientific notation.",
  options: {
    defaults: { value: "0.004500", round: 3 },
    fields: [
      { key: "value", label: "Number", type: "text", placeholder: "0.004500 or 6.02e23" },
      { key: "round", label: "Round to (significant figures, 0 to skip)", type: "number", min: 0, max: 100, step: 1 },
    ],
  },
  async run(_, o) {
    const d = parseDec(o.value);
    const n = o.round;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 100)
      throw new ToolError("Round to a whole number of figures from 0 to 100.");
    const count = d.vague ? `${d.sig} (up to ${d.sig + d.vague})` : String(d.sig);
    const rows: [string, string][] = [
      ["Significant digits", d.zero ? "0" : d.digits.split("").join(" ")],
      ["Scientific notation", sci(d)],
    ];
    if (n > 0) {
      const r = roundDec(d, n);
      rows.push([`Rounded to ${n}`, plain(r)], [`Rounded to ${n}, scientific`, sci(r)]);
    }
    return {
      primary: { label: "significant figures", value: count },
      rows,
      note: d.vague
        ? `The ${d.vague} trailing zero${d.vague > 1 ? "s" : ""} may or may not be significant. Write ${plain(d)}. with a point, or ${sci(roundDec(d, d.sig + d.vague))}, to show they count.`
        : d.zero
          ? "Zero has no significant digits by the usual rules; the count is its decimal places."
          : undefined,
    };
  },
  examples: [
    {
      name: "leading and trailing zeros",
      input: null,
      expect: (o) =>
        o.primary.value === "4" &&
        row(o, "Significant digits") === "4 5 0 0" &&
        row(o, "Rounded to 3") === "0.00450" &&
        row(o, "Scientific notation") === "4.500 × 10⁻³",
    },
    {
      name: "ambiguous zeros",
      input: null,
      opts: { value: "1200", round: 0 },
      expect: (o) => o.primary.value === "2 (up to 4)" && o.note!.includes("1200."),
    },
    {
      name: "a trailing point counts",
      input: null,
      opts: { value: "1200.", round: 2 },
      expect: (o) => o.primary.value === "4" && row(o, "Rounded to 2") === "1200",
    },
    {
      name: "scientific in, carry over",
      input: null,
      opts: { value: "9.996", round: 3 },
      expect: (o) => row(o, "Rounded to 3") === "10.0" && row(o, "Rounded to 3, scientific") === "1.00 × 10¹",
    },
    {
      name: "edge: Avogadro",
      input: null,
      opts: { value: "6.02214076 × 10^23", round: 4 },
      expect: (o) => o.primary.value === "9" && row(o, "Rounded to 4, scientific") === "6.022 × 10²³",
    },
    { name: "invalid: letters", input: null, opts: { value: "12a" }, error: "isn't a number" },
  ],
});
export default def;
