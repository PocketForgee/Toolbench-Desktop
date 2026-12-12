import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = {
  balls: number;
  weight: number;
  hydration: number;
  salt: number;
  yeast: number;
  yeastType: string;
  oil: number;
  sugar: number;
};

/** Weight of each yeast for the same rise as 1 g of instant (fresh ×3, active dry ×1.25; Fleischmann's guidance). */
const YEAST: Record<string, [string, number]> = {
  idy: ["Instant dry", 1],
  ady: ["Active dry", 1.25],
  fresh: ["Fresh", 3],
};

// Baker's percentages: everything is a share of the flour, so flour = total dough ÷ (1 + water + salt + yeast + oil
// + sugar). Check: 4 × 250 g at 65% water, 2.5% salt, 0.3% instant yeast → flour 596 g, water 387 g, salt 14.9 g,
// yeast 1.8 g; fresh yeast → 5.4 g.
const def = calc<Opt>({
  id: "pizza-and-bread-dough-calculator",
  name: "Pizza & Bread Dough Calculator",
  category: "Kitchen",
  keywords: [
    "pizza dough calculator",
    "bakers percentage",
    "dough hydration",
    "neapolitan pizza",
    "bread dough calculator",
    "how much flour",
  ],
  about:
    "Flour, water, salt, yeast, oil and sugar for any number of dough balls, from baker's percentages and hydration.",
  options: {
    defaults: { balls: 4, weight: 250, hydration: 65, salt: 2.5, yeast: 0.3, yeastType: "idy", oil: 0, sugar: 0 },
    fields: [
      { key: "balls", label: "Dough balls or loaves", type: "number", min: 1, max: 200, step: 1 },
      { key: "weight", label: "Weight of each", type: "number", min: 50, max: 5000, step: 5, unit: "g" },
      { key: "hydration", label: "Water (hydration)", type: "number", min: 40, max: 120, step: 0.5, unit: "%" },
      { key: "salt", label: "Salt", type: "number", min: 0, max: 5, step: 0.1, unit: "%" },
      { key: "yeast", label: "Yeast, as instant dry", type: "number", min: 0, max: 5, step: 0.05, unit: "%" },
      {
        key: "yeastType",
        label: "Yeast you use",
        type: "segmented",
        choices: Object.entries(YEAST).map(([k, v]) => [k, v[0]]),
      },
      { key: "oil", label: "Oil", type: "number", min: 0, max: 20, step: 0.5, unit: "%" },
      { key: "sugar", label: "Sugar", type: "number", min: 0, max: 20, step: 0.5, unit: "%" },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(YEAST, o.yeastType)) throw new ToolError("Pick a yeast.");
    const total = num(o.balls, "Balls", 1, 200) * num(o.weight, "Weight", 50, 5000);
    const p = {
      water: num(o.hydration, "Hydration", 40, 120) / 100,
      salt: num(o.salt, "Salt", 0, 5) / 100,
      yeast: num(o.yeast, "Yeast", 0, 5) / 100,
      oil: num(o.oil, "Oil", 0, 20) / 100,
      sugar: num(o.sugar, "Sugar", 0, 20) / 100,
    };
    const flour = total / (1 + p.water + p.salt + p.yeast + p.oil + p.sugar);
    const g = (x: number) => (x >= 100 ? `${Math.round(x)} g` : `${x.toFixed(1)} g`);
    return {
      primary: { label: "flour", value: g(flour) },
      rows: [
        ["Water", g(flour * p.water)],
        ["Salt", g(flour * p.salt)],
        [`Yeast, ${YEAST[o.yeastType]![0].toLowerCase()}`, g(flour * p.yeast * YEAST[o.yeastType]![1])],
        ...(p.oil ? [["Oil", g(flour * p.oil)] as [string, string]] : []),
        ...(p.sugar ? [["Sugar", g(flour * p.sugar)] as [string, string]] : []),
        ["Total dough", g(total)],
      ],
      note: "Neapolitan pizza: 60–65% water, 2.5–3% salt. Sandwich bread: 60–65%. Ciabatta: 75–80%.",
    };
  },
  examples: [
    {
      name: "4 pizza balls of 250 g",
      input: null,
      expect: (o) =>
        o.primary.value === "596 g" &&
        row(o, "Water") === "387 g" &&
        row(o, "Salt") === "14.9 g" &&
        row(o, "Yeast, instant dry") === "1.8 g",
    },
    {
      name: "fresh yeast",
      input: null,
      opts: { yeastType: "fresh" },
      expect: (o) => row(o, "Yeast, fresh") === "5.4 g",
    },
    {
      name: "edge: with oil and sugar",
      input: null,
      opts: { oil: 3, sugar: 2 },
      expect: (o) => row(o, "Oil") !== undefined && row(o, "Sugar") !== undefined,
    },
    { name: "invalid: 20% salt", input: null, opts: { salt: 20 }, error: "Salt" },
  ],
});
export default def;
