import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { words } from "../_lib/num";

type Opt = { n: string };

const ORD: Record<string, string> = {
  one: "first",
  two: "second",
  three: "third",
  five: "fifth",
  eight: "eighth",
  nine: "ninth",
  twelve: "twelfth",
};
export const ordinal = (w: string) =>
  w.replace(/(\w+)$/, (x) => ORD[x] ?? (x.endsWith("y") ? x.slice(0, -1) + "ieth" : x + "th"));

const def = calc<Opt>({
  id: "number-to-words",
  name: "Number to Words",
  category: "Utilities",
  keywords: [
    "number to words",
    "spell number",
    "lakh crore in words",
    "million in words",
    "ordinal words",
    "write number",
  ],
  about:
    "Writes a number in English words, in both the international (million, billion) and Indian (lakh, crore) systems, plus its ordinal.",
  options: {
    defaults: { n: "1234567.5" },
    fields: [{ key: "n", label: "Number", type: "text", placeholder: "1234567" }],
  },
  async run(_, { n }) {
    const s = String(n ?? "")
      .replace(/[\s,_]/g, "")
      .replace(/−/g, "-");
    const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s);
    if (!m) throw new ToolError("Enter a number, like 1234567 or 12.5.");
    if (m[2]!.length > 36) throw new ToolError("Enter up to 36 digits.");
    const neg = m[1] ? "minus " : "";
    const int = BigInt(m[2]!);
    const frac = m[3] ? " point " + [...m[3]].map((d) => words(BigInt(d))).join(" ") : "";
    const intl = neg + words(int) + frac;
    return {
      primary: { label: "in words", value: intl },
      rows: [
        ["Indian system", neg + words(int, true) + frac],
        ...(frac || neg ? [] : [["Ordinal", ordinal(words(int))] as [string, string]]),
      ],
    };
  },
  examples: [
    {
      name: "1,234,567.5",
      input: null,
      expect: (o) =>
        o.primary.value === "one million two hundred thirty-four thousand five hundred sixty-seven point five" &&
        row(o, "Indian system") === "twelve lakh thirty-four thousand five hundred sixty-seven point five",
    },
    {
      name: "ordinal of 42 is forty-second",
      input: null,
      opts: { n: "42" },
      expect: (o) => row(o, "Ordinal") === "forty-second",
    },
    {
      name: "edge: 1 lakh crore",
      input: null,
      opts: { n: "1000000000000" },
      expect: (o) => row(o, "Indian system") === "one lakh crore" && o.primary.value === "one trillion",
    },
    { name: "invalid: letters", input: null, opts: { n: "12a" }, error: "Enter a number" },
  ],
});
export default def;
