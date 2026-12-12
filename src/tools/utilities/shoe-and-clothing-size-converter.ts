import { ToolError, type CalcResult, type ToolDef } from "../../core/types";

// Shoes go through foot length. Men: US = cm − 18, UK = US − 1; women: US = cm − 17, UK = US − 2 (Nike and Adidas
// size charts, 2026); EU (Paris points, ⅔ cm) = 1.5 × (foot cm + 1.25 cm allowance), which lands on Nike and Clarks
// charts at UK 6, 8 and 9 and women's US 6; India uses UK sizes;
// Mondopoint (ISO 9407) is the foot length in mm. Sizes round to the nearest half; brands differ by up to half a size.
// Women's dresses: UK = US + 4, EU (FR/ES) = US + 32, IT = US + 36. Men's shirts: collar in inches (US/UK), EU = cm.
type Mode = "men" | "women" | "dress" | "shirt";
type Opt = { mode: Mode; system: string; size: number };

const half = (n: number) => Math.round(n * 2) / 2;
const show = (n: number) => (Number.isInteger(n) ? String(n) : `${Math.floor(n)}½`);
const LETTER_DRESS: [number, string][] = [
  [2, "XS"],
  [6, "S"],
  [10, "M"],
  [14, "L"],
  [18, "XL"],
  [22, "XXL"],
];
const LETTER_SHIRT: [number, string][] = [
  [14.5, "S"],
  [15.5, "M"],
  [16.5, "L"],
  [17.5, "XL"],
  [18.5, "XXL"],
];

function shoes(women: boolean, system: string, size: number): CalcResult {
  const d = women ? 17 : 18;
  const ukGap = women ? 2 : 1;
  const cm =
    system === "cm" ? size : system === "eu" ? size / 1.5 - 1.25 : system === "us" ? size + d : size + ukGap + d;
  if (!(cm >= 15 && cm <= 35)) throw new ToolError("That size is outside adult shoe sizes.");
  const us = half(cm - d);
  return {
    primary: { label: "Foot length", value: `${cm.toFixed(1)} cm` },
    rows: [
      ["UK", show(half(us - ukGap))],
      ["US", show(us)],
      ["EU", show(half(1.5 * (cm + 1.25)))],
      ["India", show(half(us - ukGap))],
      ["Mondopoint", `${Math.round(cm * 10)} mm`],
      ["Foot length", `${(cm / 2.54).toFixed(2)} in`],
    ],
  };
}

function dress(system: string, size: number): CalcResult {
  const us = system === "uk" ? size - 4 : system === "eu" ? size - 32 : system === "it" ? size - 36 : size;
  if (!(us >= 0 && us <= 24 && us % 2 === 0))
    throw new ToolError("Dress sizes go in steps of 2: US 0–24, UK 4–28, EU 32–56.");
  return {
    primary: { label: "Letter size", value: (LETTER_DRESS.find(([max]) => us <= max) ?? [0, "XXL"])[1] },
    rows: [
      ["US", String(us)],
      ["UK", String(us + 4)],
      ["EU (France, Spain)", String(us + 32)],
      ["Italy", String(us + 36)],
    ],
  };
}

function shirt(system: string, size: number): CalcResult {
  const inch = system === "eu" ? size / 2.54 : size;
  if (!(inch >= 13 && inch <= 20)) throw new ToolError("Collar sizes run from 13 to 20 inches (33–51 cm).");
  return {
    primary: { label: "Letter size", value: (LETTER_SHIRT.find(([max]) => inch <= max + 0.25) ?? [0, "XXL"])[1] },
    rows: [
      ["US / UK collar", `${show(half(inch))} in`],
      ["EU collar", `${Math.round(inch * 2.54)} cm`],
    ],
  };
}

const def: ToolDef<null, CalcResult, Opt> = {
  id: "shoe-and-clothing-size-converter",
  name: "Shoe & Clothing Size Converter",
  category: "Utilities",
  template: "calculator",
  keywords: [
    "shoe size converter",
    "uk to us shoe size",
    "eu shoe size",
    "dress size converter",
    "shirt collar size",
    "india shoe size",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Converts shoe sizes (UK, US, EU, India, foot length), women's dress sizes and men's shirt collars. Brands differ by up to half a size, so measure your foot when you can.",
  options: {
    defaults: { mode: "men", system: "uk", size: 8 },
    fields: [
      {
        key: "mode",
        label: "What",
        type: "segmented",
        choices: [
          ["men", "Men's shoes"],
          ["women", "Women's shoes"],
          ["dress", "Dresses"],
          ["shirt", "Shirts"],
        ],
      },
      {
        key: "system",
        label: "Size system",
        type: "select",
        choices: [
          ["uk", "UK / India"],
          ["us", "US"],
          ["eu", "EU"],
          ["cm", "Foot length (cm)"],
          ["it", "Italy (dresses)"],
        ],
      },
      { key: "size", label: "Size", type: "number", step: 0.5 },
    ],
  },
  async run(_, o) {
    if (!Number.isFinite(o.size)) throw new ToolError("Enter a size, like 8 or 8.5.");
    if (o.mode === "dress") {
      if (o.system === "cm") throw new ToolError("Pick US, UK, EU or Italy for dresses.");
      return dress(o.system, o.size);
    }
    if (o.system === "it") throw new ToolError("Italian sizes are for dresses.");
    if (o.mode === "shirt") {
      if (o.system === "cm") throw new ToolError("For shirts, pick UK or US (inches) or EU (cm).");
      return shirt(o.system, o.size);
    }
    return shoes(o.mode === "women", o.system, o.size);
  },
  examples: [
    {
      name: "men's UK 8 is US 9, EU 42½, 27 cm foot",
      input: null,
      expect: (o) => o.rows![1]![1] === "9" && o.rows![2]![1] === "42½" && o.primary.value === "27.0 cm",
    },
    {
      name: "women's US 6 is UK 4, EU 36½ or 37 by brand, 23 cm",
      input: null,
      opts: { mode: "women", system: "us", size: 6 },
      expect: (o) => o.rows![0]![1] === "4" && o.primary.value === "23.0 cm",
    },
    {
      name: "edge: a US 10 dress is UK 14, EU 42, size M",
      input: null,
      opts: { mode: "dress", system: "us", size: 10 },
      expect: (o) => o.primary.value === "M" && o.rows![1]![1] === "14" && o.rows![2]![1] === "42",
    },
    {
      name: "edge: a 39 cm EU collar is 15½ in, M",
      input: null,
      opts: { mode: "shirt", system: "eu", size: 39 },
      expect: (o) => o.primary.value === "M",
    },
    { name: "invalid: shoe size 60", input: null, opts: { system: "uk", size: 60 }, error: "outside" },
  ],
};
export default def;
