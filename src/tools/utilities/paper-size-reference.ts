import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { series: string; dpi: number; find: string };

/** ISO 216 A and B series, ISO 269 C (envelopes): halving from A0 = 1 m², rounded down to whole mm at each step. */
function iso(prefix: string, w0: number, h0: number): [string, number, number][] {
  const out: [string, number, number][] = [];
  let [w, h] = [w0, h0];
  for (let i = 0; i <= 10; i++) {
    out.push([`${prefix}${i}`, w, h]);
    [w, h] = [Math.floor(h / 2), w];
  }
  return out;
}
const SIZES: Record<string, [string, number, number][]> = {
  A: iso("A", 841, 1189),
  B: iso("B", 1000, 1414),
  C: iso("C", 917, 1297),
  US: [
    ["Letter", 215.9, 279.4],
    ["Legal", 215.9, 355.6],
    ["Tabloid / Ledger", 279.4, 431.8],
    ["Executive", 184.15, 266.7],
    ["Half Letter (Statement)", 139.7, 215.9],
    ["Government Letter", 203.2, 266.7],
    ["ANSI C", 431.8, 558.8],
    ["ANSI D", 558.8, 863.6],
  ],
  Photo: [
    ["Passport photo (India, UK, EU)", 35, 45],
    ["US passport photo", 50.8, 50.8],
    ["4×6 in (10×15 cm)", 101.6, 152.4],
    ["5×7 in", 127, 177.8],
    ["8×10 in", 203.2, 254],
    ["Business card (ISO/EU)", 55, 85],
    ["Business card (US)", 50.8, 88.9],
    ["Credit card (ID-1)", 53.98, 85.6],
  ],
  Other: [
    ["Foolscap (F4)", 210, 330],
    ["DL envelope", 110, 220],
    ["#10 envelope", 104.8, 241.3],
    ["Index card 3×5 in", 76.2, 127],
    ["Index card 4×6 in", 101.6, 152.4],
  ],
};

const fmt = (n: number) => String(+n.toFixed(2));

// ISO 216 sizes are derived (A4 = 210 × 297 mm, B5 = 176 × 250, C4 = 229 × 324), not copied, so every row agrees.
const def = calc<Opt>({
  id: "paper-size-reference",
  name: "Paper Size Reference",
  category: "Utilities",
  keywords: ["paper sizes", "a4 size", "a4 in inches", "letter vs a4", "a4 pixels 300 dpi", "envelope sizes"],
  about:
    "Every common paper size, A and B series, envelopes, US Letter and Legal, photos and cards, in millimetres, inches and pixels at the print resolution you choose.",
  options: {
    defaults: { series: "A", dpi: 300, find: "" },
    fields: [
      {
        key: "series",
        label: "Sizes",
        type: "segmented",
        choices: [
          ["A", "A"],
          ["B", "B"],
          ["C", "C envelopes"],
          ["US", "US"],
          ["Photo", "Photo & cards"],
          ["Other", "Other"],
        ],
      },
      { key: "dpi", label: "Pixels at", type: "number", min: 50, max: 2400, step: 50, unit: "dpi" },
      { key: "find", label: "Look up one size (like A4 or Letter)", type: "text" },
    ],
  },
  async run(_, o) {
    const dpi = num(o.dpi, "Resolution", 50, 2400);
    const px = (mm: number) => Math.round((mm / 25.4) * dpi);
    const want = String(o.find ?? "")
      .trim()
      .toLowerCase();
    if (want) {
      const hit = Object.values(SIZES)
        .flat()
        .find(([n]) => n.toLowerCase() === want || n.toLowerCase().startsWith(want + " "));
      if (!hit)
        throw new ToolError(`No size called "${String(o.find).slice(0, 20)}". Try A4, B5, C6, Letter or Legal.`);
      const [n, w, h] = hit;
      return {
        primary: { label: n, value: `${fmt(w)} × ${fmt(h)} mm` },
        rows: [
          ["Inches", `${fmt(w / 25.4)} × ${fmt(h / 25.4)} in`],
          ["Centimetres", `${fmt(w / 10)} × ${fmt(h / 10)} cm`],
          [`Pixels at ${dpi} dpi`, `${px(w)} × ${px(h)}`],
          ["Points (PDF)", `${Math.round((w / 25.4) * 72)} × ${Math.round((h / 25.4) * 72)} pt`],
        ],
      };
    }
    if (!Object.hasOwn(SIZES, o.series)) throw new ToolError("Pick a set of sizes.");
    const list = SIZES[o.series]!;
    return {
      primary: { label: "sizes", value: String(list.length) },
      table: {
        caption: `${o.series === "Photo" ? "Photos and cards" : o.series} (width × height)`,
        head: ["Size", "mm", "inches", `pixels at ${dpi} dpi`],
        rows: list.map(([n, w, h]) => [
          n,
          `${fmt(w)} × ${fmt(h)}`,
          `${fmt(w / 25.4)} × ${fmt(h / 25.4)}`,
          `${px(w)} × ${px(h)}`,
        ]),
      },
    };
  },
  examples: [
    {
      name: "A4 at 300 dpi",
      input: null,
      opts: { find: "a4" },
      expect: (o) =>
        o.primary.value === "210 × 297 mm" &&
        row(o, "Pixels at 300 dpi") === "2480 × 3508" &&
        row(o, "Points (PDF)") === "595 × 842 pt",
    },
    {
      name: "B and C series derive correctly",
      input: null,
      opts: { series: "B" },
      expect: (o) => o.table!.rows[5]![1] === "176 × 250",
    },
    {
      name: "edge: Letter in inches",
      input: null,
      opts: { find: "Letter" },
      expect: (o) => row(o, "Inches") === "8.5 × 11 in",
    },
    { name: "invalid: unknown size", input: null, opts: { find: "Z9" }, error: "No size called" },
  ],
});
export default def;
