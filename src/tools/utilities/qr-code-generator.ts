import { ToolError, type ToolDef } from "../../core/types";
import { int } from "../_lib/random";
import { ECC_CHOICES, matrixSvg, qrMatrix } from "../_lib/qr";

type Opt = { text: string; ecc: string; px: number; fg: string; bg: string };

// ISO/IEC 18004 via uqr: the smallest version that fits, best mask, 4-module quiet zone. Save as PNG or SVG.
const def: ToolDef<null, string, Opt> = {
  id: "qr-code-generator",
  name: "QR Code Generator",
  category: "Utilities",
  template: "generator",
  image: { name: "qr-code", scale: 1 },
  keywords: ["qr code generator", "make qr code", "qr for link", "qr code maker", "url to qr", "text to qr"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn a link or any text into a QR code that phone cameras read, with error correction and colours you choose. Save it as PNG or SVG.",
  options: {
    defaults: { text: "https://example.com", ecc: "M", px: 10, fg: "#000000", bg: "#ffffff" },
    fields: [
      { key: "text", label: "Link or text", type: "text", multiline: true },
      {
        key: "ecc",
        label: "Error correction (higher survives damage, makes a denser code)",
        type: "segmented",
        choices: ECC_CHOICES,
      },
      { key: "px", label: "Size of each square", type: "number", min: 2, max: 40, step: 1, unit: "px" },
      { key: "fg", label: "Code colour", type: "color" },
      { key: "bg", label: "Background", type: "color" },
    ],
  },
  async run(_, o) {
    const m = await qrMatrix(String(o.text ?? ""), o.ecc);
    if (String(o.fg).trim().toLowerCase() === String(o.bg).trim().toLowerCase())
      throw new ToolError("The code and background need different colours.");
    return matrixSvg(m, int(o.px, 2, 40, 10), String(o.fg || "#000000"), String(o.bg || "#ffffff"));
  },
  examples: [
    {
      name: "a link at Medium: version 2, 25 squares a side",
      input: null,
      expect: (s) => s.startsWith("<svg") && s.includes('width="330"'),
    },
    {
      name: "High error correction makes it bigger",
      input: null,
      opts: { ecc: "H" },
      expect: (s) => s.includes('width="370"'),
    },
    { name: "edge: colours are escaped", input: null, opts: { fg: '#123"x' }, expect: (s) => s.includes("&quot;x") },
    { name: "invalid: empty", input: null, opts: { text: "" }, error: "Type what the code" },
    { name: "invalid: too long", input: null, opts: { text: "x".repeat(3000) }, error: "Too much" },
  ],
};
export default def;
