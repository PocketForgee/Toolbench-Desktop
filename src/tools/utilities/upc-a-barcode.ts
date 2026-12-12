import type { ToolDef } from "../../core/types";
import { barsSvg, upcA } from "../_lib/barcode";

type Opt = { code: string };

// UPC-A (GTIN-12): 11 digits plus a check digit; the same bars as an EAN-13 starting with 0.
const def: ToolDef<null, string, Opt> = {
  id: "upc-a-barcode",
  name: "UPC-A Barcode",
  category: "Utilities",
  template: "generator",
  image: { name: "upc-a", scale: 3 },
  keywords: ["upc barcode", "upc a", "gtin 12", "product barcode", "us retail barcode", "upc check digit"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Make a UPC-A retail barcode from 11 digits, with the check digit worked out, or check a 12-digit code.",
  options: {
    defaults: { code: "03600029145" },
    fields: [{ key: "code", label: "11 or 12 digits", type: "text", placeholder: "03600029145" }],
  },
  async run(_, o) {
    return barsSvg(upcA(String(o.code ?? "")), 2, 90);
  },
  examples: [
    {
      name: "check digit 2 is added",
      input: null,
      expect: (s) =>
        s.includes(">0</text>") &&
        s.includes(">36000</text>") &&
        s.includes(">29145</text>") &&
        s.includes(">2</text>"),
    },
    {
      name: "a full code is checked",
      input: null,
      opts: { code: "012345678905" },
      expect: (s) => s.includes(">12345</text>"),
    },
    { name: "edge: dashes ignored", input: null, opts: { code: "0-36000-29145" }, expect: (s) => s.startsWith("<svg") },
    { name: "invalid: wrong check digit", input: null, opts: { code: "036000291453" }, error: "should be 2" },
  ],
};
export default def;
