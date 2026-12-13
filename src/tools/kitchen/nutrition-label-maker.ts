import { ToolError } from "../../core/types";
import { PRINT_FIELDS, str, textH, type Align, type Design, type El } from "../_lib/design";
import { makerTool } from "../_lib/maker";

type Opt = {
  name: string;
  style: string;
  servings: number;
  serving: string;
  grams: number;
  kcal: number;
  fat: number;
  sat: number;
  trans: number;
  chol: number;
  sodium: number;
  carbs: number;
  fiber: number;
  sugars: number;
  added: number;
  protein: number;
  vitd: number;
  calcium: number;
  iron: number;
  potassium: number;
  print: string;
};

// FDA daily values (21 CFR 101.9, 2016 rule) for adults and children 4 and over.
const DV = {
  fat: 78,
  sat: 20,
  chol: 300,
  sodium: 2300,
  carbs: 275,
  fiber: 28,
  added: 50,
  vitd: 20,
  calcium: 1300,
  iron: 18,
  potassium: 4700,
};

/** FDA rounding for the amount shown on a US label. */
export function usRound(kind: "kcal" | "fat" | "mg" | "chol" | "g", v: number): string {
  if (kind === "kcal") return String(v < 5 ? 0 : v <= 50 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10);
  if (kind === "fat") return v < 0.5 ? "0g" : v < 5 ? `${Math.round(v * 2) / 2}g` : `${Math.round(v)}g`;
  if (kind === "chol") return v < 2 ? "0mg" : v <= 5 ? "Less than 5mg" : `${Math.round(v / 5) * 5}mg`;
  if (kind === "mg") return v < 5 ? "0mg" : v <= 140 ? `${Math.round(v / 5) * 5}mg` : `${Math.round(v / 10) * 10}mg`;
  return v < 0.5 ? "0g" : v < 1 ? "Less than 1g" : `${Math.round(v)}g`;
}

const pct = (v: number, dv: number) => `${Math.round((v / dv) * 100)}%`;
const num = (v: unknown, what: string, hi = 100000) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > hi)
    throw new ToolError(`${what} must be a number from 0 to ${hi.toLocaleString("en")}.`);
  return n;
};

const W = 64;
const L = 2.5;
const IW = W - 2 * L;

function usLabel(o: Opt): Design {
  const v = (k: keyof typeof DV | "kcal" | "trans" | "sugars" | "protein") => num(o[k], k);
  const els: El[] = [];
  let y = 2;
  const bar = (h: number) => {
    els.push({ t: "rect", x: L, y, w: IW, h, fill: "#000000" });
    y += h + 0.8;
  };
  const hair = () => {
    els.push({ t: "line", x: L, y, w: IW, h: 0, stroke: "#000000", sw: 0.5 });
    y += 0.8;
  };
  const row = (
    label: string,
    right: string,
    opts: { bold?: boolean; size?: number; indent?: number; rule?: boolean } = {},
  ) => {
    const size = opts.size ?? 7;
    const x = L + (opts.indent ?? 0);
    els.push({
      t: "text",
      x,
      y,
      w: IW - (opts.indent ?? 0) - 12,
      text: label,
      size,
      bold: opts.bold,
      color: "#000000",
      max: 1,
    });
    els.push({
      t: "text",
      x: W - L - 14,
      y,
      w: 14,
      text: right,
      size,
      bold: true,
      color: "#000000",
      align: "right",
      max: 1,
    });
    y += size * 1.32 * (25.4 / 72) + 0.4;
    if (opts.rule !== false) hair();
  };
  const name = str(o.name, 60);
  if (name) {
    els.push({ t: "text", x: L, y, w: IW, text: name, size: 7, color: "#000000", max: 1 });
    y += 3.5;
  }
  els.push({ t: "text", x: L, y, w: IW, text: "Nutrition Facts", size: 18, bold: true, color: "#000000", max: 1 });
  y += 8.2;
  hair();
  els.push({
    t: "text",
    x: L,
    y,
    w: IW,
    text: `${num(o.servings, "Servings", 1000)} servings per container`,
    size: 7.5,
    color: "#000000",
    max: 1,
  });
  y += 3.6;
  row("Serving size", `${str(o.serving, 30)} (${num(o.grams, "Serving grams", 10000)}g)`, {
    bold: true,
    size: 8.5,
    rule: false,
  });
  bar(2.6);
  els.push({ t: "text", x: L, y, w: IW, text: "Amount per serving", size: 6.5, bold: true, color: "#000000" });
  y += 2.6;
  els.push({ t: "text", x: L, y, w: IW, text: "Calories", size: 15, bold: true, color: "#000000" });
  els.push({
    t: "text",
    x: W - L - 24,
    y: y - 1,
    w: 24,
    text: usRound("kcal", v("kcal")),
    size: 19,
    bold: true,
    color: "#000000",
    align: "right",
  });
  y += 7.4;
  bar(1.3);
  els.push({
    t: "text",
    x: L,
    y,
    w: IW,
    text: "% Daily Value*",
    size: 6.5,
    bold: true,
    color: "#000000",
    align: "right",
  });
  y += 2.8;
  hair();
  const line = (label: string, amount: string, dv: string, bold: boolean, indent = 0) =>
    row(`${label} ${amount}`, dv, { bold, indent });
  line("Total Fat", usRound("fat", v("fat")), pct(v("fat"), DV.fat), true);
  line("Saturated Fat", usRound("fat", v("sat")), pct(v("sat"), DV.sat), false, 3);
  line("Trans Fat", usRound("fat", v("trans")), "", false, 3);
  line("Cholesterol", usRound("chol", v("chol")), pct(v("chol"), DV.chol), true);
  line("Sodium", usRound("mg", v("sodium")), pct(v("sodium"), DV.sodium), true);
  line("Total Carbohydrate", usRound("g", v("carbs")), pct(v("carbs"), DV.carbs), true);
  line("Dietary Fiber", usRound("g", v("fiber")), pct(v("fiber"), DV.fiber), false, 3);
  line("Total Sugars", usRound("g", v("sugars")), "", false, 3);
  line(`Includes ${usRound("g", v("added"))} Added Sugars`, "", pct(v("added"), DV.added), false, 6);
  row(`Protein ${usRound("g", v("protein"))}`, "", { bold: true, rule: false });
  bar(2.6);
  const vit = (label: string, amount: string, k: keyof typeof DV) => row(`${label} ${amount}`, pct(v(k), DV[k]), {});
  vit("Vitamin D", `${Math.round(v("vitd") * 10) / 10}mcg`, "vitd");
  vit("Calcium", `${Math.round(v("calcium"))}mg`, "calcium");
  vit("Iron", `${Math.round(v("iron") * 10) / 10}mg`, "iron");
  row(`Potassium ${Math.round(v("potassium"))}mg`, pct(v("potassium"), DV.potassium), { rule: false });
  bar(1.3);
  els.push({
    t: "text",
    x: L,
    y,
    w: IW,
    text: "* The % Daily Value (DV) tells you how much a nutrient in a serving of food contributes to a daily diet. 2,000 calories a day is used for general nutrition advice.",
    size: 5.5,
    color: "#000000",
    max: 4,
  });
  y += 10;
  els.unshift({ t: "rect", x: 1, y: 1, w: W - 2, h: y - 1, stroke: "#000000", sw: 1 });
  return { w: W, h: y + 1, bg: "#ffffff", els };
}

/** A per-100 g and per-serving table, the layout used in India, the EU and the UK. */
function tableLabel(o: Opt): Design {
  const g = num(o.grams, "Serving grams", 10000);
  if (!g) throw new ToolError("Serving grams must be more than 0 for a per-100 g table.");
  const per = (x: number) => [x * (100 / g), x];
  const f = (x: number) => (x < 10 ? (Math.round(x * 10) / 10).toFixed(1) : String(Math.round(x)));
  const kcal = num(o.kcal, "Calories");
  const rows: [string, number[], string, boolean][] = [
    ["Energy", per(kcal * 4.184), "kJ", true],
    ["", per(kcal), "kcal", true],
    ["Fat", per(num(o.fat, "Fat")), "g", true],
    ["  of which saturates", per(num(o.sat, "Saturated fat")), "g", false],
    ["  trans fat", per(num(o.trans, "Trans fat")), "g", false],
    ["Carbohydrate", per(num(o.carbs, "Carbohydrate")), "g", true],
    ["  of which sugars", per(num(o.sugars, "Sugars")), "g", false],
    ["  added sugars", per(num(o.added, "Added sugars")), "g", false],
    ["Fibre", per(num(o.fiber, "Fibre")), "g", true],
    ["Protein", per(num(o.protein, "Protein")), "g", true],
    ["Salt", per((num(o.sodium, "Sodium") * 2.5) / 1000), "g", true],
  ];
  const els: El[] = [];
  let y = 3;
  const name = str(o.name, 60);
  els.push({
    t: "text",
    x: L,
    y,
    w: IW,
    text: name ? `${name} · Nutrition information` : "Nutrition information",
    size: 9,
    bold: true,
    color: "#000000",
    max: 2,
  });
  y += 5;
  const head = ["", "Per 100 g", `Per serving (${f(g)} g)`];
  const cx = [L, L + 26, L + 40];
  const cw = [26, 14, IW - 40];
  const cell = (texts: string[], bold: boolean) => {
    const cells = texts.map((t, i) => ({
      t: "text" as const,
      x: cx[i]!,
      y,
      w: cw[i]!,
      text: t,
      size: 6.8,
      bold,
      color: "#000000",
      align: (i ? "right" : "left") as Align,
      max: 2,
    }));
    els.push(...cells);
    y += Math.max(...cells.map(textH)) + 0.6;
    els.push({ t: "line", x: L, y, w: IW, h: 0, stroke: "#000000", sw: 0.4 });
    y += 0.8;
  };
  cell(head, true);
  for (const [label, [a, b], unit, bold] of rows)
    cell([label, `${f(a!)} ${unit}`, `${f(b!)} ${unit}`], bold && !!label);
  els.push({
    t: "text",
    x: L,
    y: y + 0.5,
    w: IW,
    text: `${num(o.servings, "Servings", 1000)} servings per pack.`,
    size: 6,
    color: "#000000",
  });
  y += 4;
  els.unshift({ t: "rect", x: 1, y: 1, w: W - 2, h: y - 1, stroke: "#000000", sw: 0.8 });
  return { w: W, h: y + 1, bg: "#ffffff", els };
}

const n = (key: keyof Opt, label: string, unit: string, step = 1) => ({
  key,
  label,
  type: "number" as const,
  min: 0,
  step,
  unit,
});

export default makerTool<Opt>({
  id: "nutrition-label-maker",
  name: "Nutrition Label Maker",
  category: "Kitchen",
  keywords: [
    "nutrition label",
    "nutrition facts",
    "food label",
    "fda label",
    "nutrition table",
    "food packaging label",
  ],
  about:
    "Make a nutrition label from the amounts in one serving: the US Nutrition Facts panel (with the FDA's rounding and % Daily Values), or a per 100 g and per serving table as used in India, the EU and the UK. Check the rules for your market before selling food.",
  options: {
    defaults: {
      name: "Peanut Chikki",
      style: "us",
      servings: 8,
      serving: "2 pieces",
      grams: 30,
      kcal: 152,
      fat: 8.4,
      sat: 1.4,
      trans: 0,
      chol: 0,
      sodium: 38,
      carbs: 15.2,
      fiber: 1.6,
      sugars: 10.1,
      added: 9.5,
      protein: 4.9,
      vitd: 0,
      calcium: 20,
      iron: 0.9,
      potassium: 140,
      print: "plain",
    },
    fields: [
      { key: "name", label: "Product", type: "text" },
      {
        key: "style",
        label: "Label",
        type: "segmented",
        choices: [
          ["us", "US Nutrition Facts"],
          ["table", "Per 100 g table"],
        ],
      },
      n("servings", "Servings per container", ""),
      { key: "serving", label: "Serving size in words", type: "text" },
      n("grams", "Serving weight", "g"),
      n("kcal", "Calories", "kcal"),
      n("fat", "Total fat", "g", 0.1),
      n("sat", "Saturated fat", "g", 0.1),
      n("trans", "Trans fat", "g", 0.1),
      n("chol", "Cholesterol", "mg"),
      n("sodium", "Sodium", "mg"),
      n("carbs", "Total carbohydrate", "g", 0.1),
      n("fiber", "Dietary fibre", "g", 0.1),
      n("sugars", "Total sugars", "g", 0.1),
      n("added", "Added sugars", "g", 0.1),
      n("protein", "Protein", "g", 0.1),
      { ...n("vitd", "Vitamin D", "mcg", 0.1), when: (o) => o.style !== "table" },
      { ...n("calcium", "Calcium", "mg"), when: (o) => o.style !== "table" },
      { ...n("iron", "Iron", "mg", 0.1), when: (o) => o.style !== "table" },
      { ...n("potassium", "Potassium", "mg"), when: (o) => o.style !== "table" },
      ...PRINT_FIELDS,
    ],
  },
  designs: (o) => [o.style === "table" ? tableLabel(o) : usLabel(o)],
  file: (o) => `Nutrition label ${str(o.name, 60)}`,
  examples: [
    {
      name: "US panel",
      input: null,
      expect: (s) =>
        s.includes("Nutrition Facts") && s.includes("Total Fat 8g") && s.includes("11%") && s.includes(">150<"),
    },
    {
      name: "edge: per 100 g table",
      input: null,
      opts: { style: "table" },
      expect: (s) => s.includes("Per 100 g") && s.includes("507 kcal"),
    },
    { name: "invalid: negative fat", input: null, opts: { fat: -1 }, error: "must be a number" },
  ],
});
