import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { eNote, parseDec, plain, roundDec, sci, sup } from "./significant-figures-calculator";

type Opt = { value: string; figs: number };

// Exact (the digits are moved as text, never through a float). Engineering notation keeps the power a multiple of 3.
// Checks: 123000 → 1.23 × 10⁵ and 123 × 10³; 6.022 × 10^23 → 602,200,000,000,000,000,000,000.
const def = calc<Opt>({
  id: "scientific-notation-converter",
  name: "Scientific Notation Converter",
  category: "Math",
  keywords: [
    "scientific notation converter",
    "standard form",
    "e notation",
    "engineering notation",
    "powers of ten",
    "convert to decimal",
  ],
  about:
    "Convert a number between standard decimal, scientific notation (standard form), E notation and engineering notation, exactly, with optional rounding to significant figures.",
  options: {
    defaults: { value: "123000", figs: 0 },
    fields: [
      { key: "value", label: "Number", type: "text", placeholder: "0.00045 or 6.022 × 10^23 or 1.5e-7" },
      { key: "figs", label: "Significant figures (0 keeps them all)", type: "number", min: 0, max: 100, step: 1 },
    ],
  },
  async run(_, o) {
    let d = parseDec(o.value);
    const n = o.figs;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 100)
      throw new ToolError("Significant figures must be a whole number from 0 to 100.");
    if (n > 0) d = roundDec(d, n);
    const e3 = Math.floor(d.exp / 3) * 3;
    const shift = d.exp - e3;
    const m = d.digits.padEnd(shift + 1, "0");
    const eng = d.zero
      ? "0"
      : `${d.neg ? "−" : ""}${m.slice(0, shift + 1)}${m.length > shift + 1 ? "." + m.slice(shift + 1) : ""} × 10${sup(e3)}`;
    return {
      primary: { label: "scientific notation", value: d.zero ? "0" : sci(d) },
      rows: [
        ["Standard decimal", plain(d, true).replace(/\.$/, "")],
        ["E notation", d.zero ? "0" : eNote(d)],
        ["Engineering", eng],
        ["Power of ten", d.zero ? "none" : String(d.exp).replace("-", "−")],
      ],
    };
  },
  examples: [
    {
      name: "big",
      input: null,
      expect: (o) =>
        o.primary.value === "1.23 × 10⁵" &&
        row(o, "E notation") === "1.23e5" &&
        row(o, "Engineering") === "123 × 10³" &&
        row(o, "Standard decimal") === "123,000",
    },
    {
      name: "small",
      input: null,
      opts: { value: "4.5e-3" },
      expect: (o) =>
        o.primary.value === "4.5 × 10⁻³" &&
        row(o, "Standard decimal") === "0.0045" &&
        row(o, "Engineering") === "4.5 × 10⁻³",
    },
    {
      name: "huge, written out",
      input: null,
      opts: { value: "6.022 × 10^23" },
      expect: (o) =>
        row(o, "Standard decimal") === "602,200,000,000,000,000,000,000" && row(o, "Engineering") === "602.2 × 10²¹",
    },
    {
      name: "edge: negative, rounded",
      input: null,
      opts: { value: "-0.000123456", figs: 3 },
      expect: (o) => o.primary.value === "−1.23 × 10⁻⁴" && row(o, "Engineering") === "−123 × 10⁻⁶",
    },
    { name: "invalid", input: null, opts: { value: "ten" }, error: "isn't a number" },
  ],
});
export default def;
