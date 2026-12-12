import { ToolError } from "../../core/types";
import { calc } from "../_lib/calc";
import { fromRoman, toRoman } from "../_lib/num";

type Opt = { v: string };

const def = calc<Opt>({
  id: "roman-numeral-converter",
  name: "Roman Numeral Converter",
  category: "Utilities",
  keywords: ["roman numerals", "roman to number", "number to roman", "mcmxc", "roman numeral converter"],
  about: "Numbers to Roman numerals and back, 1 to 3999; only the standard form is accepted (IV, not IIII).",
  options: {
    defaults: { v: "2026" },
    fields: [{ key: "v", label: "Number or numeral", type: "text", placeholder: "2026 or MMXXVI" }],
  },
  async run(_, { v }) {
    const s = String(v ?? "").trim();
    if (!s) throw new ToolError("Enter a number or a Roman numeral.");
    if (/^\d+$/.test(s)) return { primary: { label: `${s} in Roman numerals`, value: toRoman(Number(s)) } };
    return { primary: { label: `${s.toUpperCase()} is`, value: String(fromRoman(s)) } };
  },
  examples: [
    { name: "2026 is MMXXVI", input: null, expect: (o) => o.primary.value === "MMXXVI" },
    { name: "mcmxc is 1990", input: null, opts: { v: "mcmxc" }, expect: (o) => o.primary.value === "1990" },
    {
      name: "edge: 3999 is MMMCMXCIX",
      input: null,
      opts: { v: "3999" },
      expect: (o) => o.primary.value === "MMMCMXCIX",
    },
    { name: "invalid: IIII isn't standard", input: null, opts: { v: "IIII" }, error: "written IV" },
  ],
});
export default def;
