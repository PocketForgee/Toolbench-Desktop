import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { adults: number; kids: number; hours: number; meal: string; drinks: string };

const kg = (g: number) => (g >= 1000 ? `${fmtSig(Math.ceil(g / 100) / 10, 4)} kg` : `${Math.ceil(g / 50) * 50} g`);

// Caterers' rules of thumb, per adult; a child under 12 counts as half. Main meal: 170 g of meat, fish or paneer
// (about 6 oz), 150 g cooked rice or pasta (about 60 g dry), 2 sides of 120 g, 1.5 rolls or breads, 1 dessert.
// Snacks only: 12 bites for the first 2 hours and 3 more per extra hour; 5 bites before a meal. Drinks: 2 in the first
// hour then 1 an hour, 250 ml each; ice 0.5 kg a person. Cross-check: 20 adults, 3 hours, full meal → 3.4 kg main,
// 3 kg cooked rice, 30 breads, 80 drinks (20 L).
const def = calc<Opt>({
  id: "party-food-quantity-planner",
  name: "Party Food Quantity Planner",
  category: "Kitchen",
  keywords: [
    "party food calculator",
    "how much food per person",
    "catering quantities",
    "food for guests",
    "party planning",
    "drinks per guest",
  ],
  about:
    "How much food, drink and ice to buy for a party from the number of adults and children, how long it lasts and whether there's a full meal.",
  options: {
    defaults: { adults: 20, kids: 0, hours: 3, meal: "meal", drinks: "yes" },
    fields: [
      { key: "adults", label: "Adults", type: "number", min: 0, max: 5000, step: 1 },
      { key: "kids", label: "Children under 12", type: "number", min: 0, max: 5000, step: 1 },
      { key: "hours", label: "How long", type: "number", min: 1, max: 12, step: 0.5, unit: "hours" },
      {
        key: "meal",
        label: "Food",
        type: "segmented",
        choices: [
          ["meal", "Full meal"],
          ["snacks", "Snacks only"],
        ],
      },
      {
        key: "drinks",
        label: "Drinks and ice",
        type: "segmented",
        choices: [
          ["yes", "Include"],
          ["no", "Leave out"],
        ],
      },
    ],
  },
  async run(_, o) {
    const a = num(o.adults, "Adults", 0, 5000);
    const k = num(o.kids ?? 0, "Children", 0, 5000);
    const h = num(o.hours, "Hours", 0.5, 24);
    const p = a + k / 2;
    if (p <= 0) throw new ToolError("Add at least one guest.");
    const meal = o.meal !== "snacks";
    const bites = meal ? 5 : 12 + Math.max(0, h - 2) * 3;
    const rows: [string, string][] = [["Snack bites", String(Math.ceil(p * bites))]];
    if (meal)
      rows.push(
        ["Main (meat, fish or paneer)", kg(p * 170)],
        ["Rice or pasta, cooked", kg(p * 150)],
        ["Two sides, each", kg(p * 120)],
        ["Breads or rolls", String(Math.ceil(p * 1.5))],
        ["Desserts", String(Math.ceil(p))],
      );
    if (o.drinks !== "no") {
      const d = Math.ceil(p * (2 + Math.max(0, h - 1)));
      rows.push(["Drinks (250 ml)", `${d} (${fmtSig(Math.ceil(d * 2.5) / 10, 4)} L)`], ["Ice", kg(p * 500)]);
    }
    return {
      primary: { label: "servings (children count half)", value: fmtSig(p, 6) },
      rows,
      note: "Rules of thumb from caterers; add about 10% if your crowd eats big or the menu has few choices.",
    };
  },
  examples: [
    {
      name: "20 adults, 3 hours, full meal",
      input: null,
      expect: (o) =>
        row(o, "Main (meat, fish or paneer)") === "3.4 kg" &&
        row(o, "Rice or pasta, cooked") === "3 kg" &&
        row(o, "Breads or rolls") === "30" &&
        row(o, "Drinks (250 ml)") === "80 (20 L)",
    },
    {
      name: "snacks only for 4 hours with children",
      input: null,
      opts: { adults: 10, kids: 4, hours: 4, meal: "snacks" },
      expect: (o) => o.primary.value === "12" && row(o, "Snack bites") === "216" && row(o, "Desserts") === undefined,
    },
    {
      name: "edge: no drinks",
      input: null,
      opts: { drinks: "no" },
      expect: (o) => row(o, "Ice") === undefined,
    },
    { name: "invalid: nobody coming", input: null, opts: { adults: 0, kids: 0 }, error: "guest" },
  ],
});
export default def;
