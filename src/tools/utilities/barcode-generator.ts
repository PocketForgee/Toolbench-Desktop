import { ToolError, type ToolDef } from "../../core/types";
import { barsSvg, code128, code39, ean13, ean8, upcA, type Bars } from "../_lib/barcode";
import { int } from "../_lib/random";

type Opt = { kind: string; text: string; x: number; h: number; label: boolean };

const KINDS: Record<string, [string, (s: string) => Bars]> = {
  code128: ["Code 128 (any text)", code128],
  code39: ["Code 39 (capitals, digits)", code39],
  ean13: ["EAN-13 (retail)", ean13],
  ean8: ["EAN-8 (small retail)", ean8],
  upca: ["UPC-A (US retail)", upcA],
};

// Encodings checked against JsBarcode in tests/barcode.test.ts.
const def: ToolDef<null, string, Opt> = {
  id: "barcode-generator",
  name: "Barcode Generator",
  category: "Utilities",
  template: "generator",
  image: { name: "barcode", scale: 2 },
  keywords: ["barcode generator", "code 128", "code 39", "make barcode", "barcode maker", "label barcode"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make Code 128, Code 39, EAN-13, EAN-8 or UPC-A barcodes for labels, stock and tickets, with check digits worked out for you. Save as PNG or SVG.",
  options: {
    defaults: { kind: "code128", text: "INV-2026-0042", x: 2, h: 80, label: true },
    fields: [
      { key: "kind", label: "Type", type: "select", choices: Object.entries(KINDS).map(([k, v]) => [k, v[0]]) },
      { key: "text", label: "Content", type: "text" },
      { key: "x", label: "Bar width", type: "number", min: 1, max: 8, step: 1, unit: "px" },
      { key: "h", label: "Height", type: "number", min: 20, max: 400, step: 10, unit: "px" },
      { key: "label", label: "Print the text under it", type: "toggle" },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(KINDS, o.kind)) throw new ToolError("Pick a barcode type.");
    return barsSvg(
      KINDS[o.kind]![1](String(o.text ?? "").trim()),
      int(o.x, 1, 8, 2),
      int(o.h, 20, 400, 80),
      o.label === true,
    );
  },
  examples: [
    {
      name: "Code 128 of an invoice number",
      input: null,
      expect: (s) => s.startsWith("<svg") && s.includes(">INV-2026-0042</text>"),
    },
    {
      name: "EAN-13 adds the check digit",
      input: null,
      opts: { kind: "ean13", text: "400638133393" },
      expect: (s) => s.includes(">4</text>") && s.includes(">006381</text>") && s.includes(">333931</text>"),
    },
    {
      name: "edge: Code 39 upper-cases",
      input: null,
      opts: { kind: "code39", text: "abc-1" },
      expect: (s) => s.includes(">ABC-1</text>"),
    },
    {
      name: "invalid: wrong check digit",
      input: null,
      opts: { kind: "ean13", text: "4006381333932" },
      error: "check digit should be 1",
    },
    {
      name: "invalid: Code 39 lower symbol",
      input: null,
      opts: { kind: "code39", text: "a@b" },
      error: "Code 39 takes",
    },
  ],
};
export default def;
