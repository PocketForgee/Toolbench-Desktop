import type { ToolDef } from "../../core/types";
import { barsSvg, ean13 } from "../_lib/barcode";

type Opt = { code: string };

// GTIN-13 / EAN-13 (ISO/IEC 15420): 12 digits plus a mod-10 check digit, first digit set by the left-half parity.
const def: ToolDef<null, string, Opt> = {
  id: "ean-13-barcode",
  name: "EAN-13 Barcode",
  category: "Utilities",
  template: "generator",
  image: { name: "ean-13", scale: 3 },
  keywords: ["ean 13", "ean barcode", "gtin 13", "product barcode", "retail barcode", "isbn barcode"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make an EAN-13 retail barcode (also used for ISBN book codes starting 978) from 12 digits, with the check digit added, or check a 13-digit code.",
  options: {
    defaults: { code: "590123412345" },
    fields: [{ key: "code", label: "12 or 13 digits", type: "text", placeholder: "590123412345" }],
  },
  async run(_, o) {
    return barsSvg(ean13(String(o.code ?? "")), 2, 90);
  },
  examples: [
    {
      name: "check digit 7 is added",
      input: null,
      expect: (s) => s.includes(">5</text>") && s.includes(">901234</text>") && s.includes(">123457</text>"),
    },
    {
      name: "an ISBN-13",
      input: null,
      opts: { code: "978-0-306-40615-7" },
      expect: (s) => s.includes(">780306</text>") && s.includes(">406157</text>"),
    },
    {
      name: "edge: spaces and dashes are ignored",
      input: null,
      opts: { code: "5 901234 12345" },
      expect: (s) => s.includes(">123457</text>"),
    },
    { name: "invalid: wrong check digit", input: null, opts: { code: "5901234123458" }, error: "should be 7" },
    { name: "invalid: letters", input: null, opts: { code: "ABC" }, error: "12 digits" },
  ],
};
export default def;
