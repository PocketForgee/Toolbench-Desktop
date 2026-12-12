import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { meat: string; done: string; kg: number; cm: number };

/** [label, oven °C, minutes per 500 g + extra minutes by doneness, USDA safe minimum °C]. */
const MEAT: Record<string, { label: string; oven: number; min: number; times: Record<string, [number, number]> }> = {
  beef: { label: "Beef roast", oven: 190, min: 63, times: { rare: [15, 15], medium: [20, 20], well: [25, 25] } },
  lamb: {
    label: "Lamb leg or shoulder",
    oven: 190,
    min: 63,
    times: { rare: [15, 15], medium: [20, 20], well: [25, 25] },
  },
  pork: { label: "Pork roast", oven: 190, min: 63, times: { medium: [25, 20], well: [30, 20] } },
  chicken: { label: "Whole chicken", oven: 200, min: 74, times: { well: [20, 20] } },
  turkey: { label: "Whole turkey", oven: 180, min: 74, times: { well: [20, 20] } },
  fish: { label: "Fish (fillet or whole)", oven: 200, min: 63, times: { well: [0, 0] } },
};
/** Core temperature at serving, °C: chefs' doneness for red meat, USDA safe minimum for the rest. */
const TARGET: Record<string, number> = { rare: 52, medium: 60, well: 71 };

const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.round(m)} min`);
const cf = (c: number) => `${c} °C (${Math.round((c * 9) / 5 + 32)} °F)`;

// Time = minutes per 500 g × weight + extra (UK roasting rules of thumb); fish 10 minutes per 2.5 cm of thickness
// (Canadian rule). Safe minimum core temperatures from USDA FSIS: whole beef, lamb, pork, fish 145 °F (63 °C) with a
// 3-minute rest; poultry 165 °F (74 °C). Checks: 1.5 kg beef, medium → 1 h 20 min at 190 °C; 1.8 kg chicken → 1 h
// 32 min, 74 °C; 3 cm fish → 12 min.
const def = calc<Opt>({
  id: "meat-cooking-time-and-temp",
  name: "Meat Cooking Time & Temp",
  category: "Kitchen",
  keywords: [
    "roasting time",
    "meat temperature",
    "how long to roast",
    "chicken cooking time",
    "internal temperature",
    "meat thermometer",
  ],
  about:
    "Roasting time and oven temperature for beef, lamb, pork, chicken, turkey or fish by weight and doneness, with the core temperature to check for (USDA safe minimums).",
  options: {
    defaults: { meat: "beef", done: "medium", kg: 1.5, cm: 3 },
    fields: [
      { key: "meat", label: "Meat", type: "select", choices: Object.entries(MEAT).map(([k, v]) => [k, v.label]) },
      {
        key: "done",
        label: "Doneness",
        type: "segmented",
        choices: [
          ["rare", "Rare"],
          ["medium", "Medium"],
          ["well", "Well done"],
        ],
        when: (o) => ["beef", "lamb", "pork"].includes(String(o.meat)),
      },
      {
        key: "kg",
        label: "Weight",
        type: "number",
        min: 0.2,
        max: 15,
        step: 0.05,
        unit: "kg",
        when: (o) => o.meat !== "fish",
      },
      {
        key: "cm",
        label: "Thickness at the thickest part",
        type: "number",
        min: 0.5,
        max: 20,
        step: 0.5,
        unit: "cm",
        when: (o) => o.meat === "fish",
      },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(MEAT, o.meat)) throw new ToolError("Pick a meat.");
    const m = MEAT[o.meat]!;
    const done = Object.hasOwn(m.times, o.done) ? o.done : Object.keys(m.times).at(-1)!;
    let mins: number;
    let rest: string;
    if (o.meat === "fish") {
      mins = (num(o.cm, "Thickness", 0.5, 20) / 2.5) * 10;
      rest = "none needed";
    } else {
      const [per, extra] = m.times[done]!;
      mins = (num(o.kg, "Weight", 0.2, 15) / 0.5) * per + extra;
      rest = o.meat === "chicken" || o.meat === "turkey" ? "15–30 min under foil" : "10–20 min under foil";
    }
    const target = ["beef", "lamb", "pork"].includes(o.meat)
      ? Math.max(TARGET[done]!, o.meat === "pork" ? 63 : 0)
      : m.min;
    return {
      primary: { label: "roasting time", value: hm(mins) },
      rows: [
        ["Oven", `${cf(m.oven)}, ${m.oven - 20} °C fan`],
        ["Take it out at", cf(target - (o.meat === "fish" ? 0 : 3))],
        ["Core after resting", cf(target)],
        ["Rest", rest],
        ["USDA safe minimum", cf(m.min)],
      ],
      note:
        target < m.min
          ? "Rare is below the USDA safe minimum for whole cuts; times are a guide, a thermometer in the thickest part decides."
          : "Times are a guide; a thermometer in the thickest part, away from bone, decides.",
    };
  },
  examples: [
    {
      name: "1.5 kg beef, medium",
      input: null,
      expect: (o) => o.primary.value === "1 h 20 min" && row(o, "Core after resting") === "60 °C (140 °F)",
    },
    {
      name: "1.8 kg chicken",
      input: null,
      opts: { meat: "chicken", kg: 1.8 },
      expect: (o) => o.primary.value === "1 h 32 min" && row(o, "Core after resting") === "74 °C (165 °F)",
    },
    {
      name: "edge: 3 cm fish",
      input: null,
      opts: { meat: "fish" },
      expect: (o) => o.primary.value === "12 min" && row(o, "Take it out at") === "63 °C (145 °F)",
    },
    { name: "invalid: unknown meat", input: null, opts: { meat: "tofu" }, error: "Pick a meat" },
  ],
});
export default def;
