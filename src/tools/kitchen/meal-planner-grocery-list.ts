import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { plan: string; dishes: string };

const UNIT: Record<string, [string, number]> = {
  g: ["g", 1],
  kg: ["g", 1000],
  ml: ["ml", 1],
  l: ["ml", 1000],
  tsp: ["tsp", 1],
  tbsp: ["tbsp", 1],
  cup: ["cup", 1],
  cups: ["cup", 1],
  pc: ["", 1],
  pcs: ["", 1],
};
const show = (v: number, u: string) =>
  u === "g" && v >= 1000
    ? `${+(v / 1000).toFixed(2)} kg`
    : u === "ml" && v >= 1000
      ? `${+(v / 1000).toFixed(2)} l`
      : `${+v.toFixed(2)}${u ? " " + u : ""}`;

/** "toor dal 150 g" → { name, qty, unit }; "onion 1" → count; "salt" → no amount. */
export function ingredient(s: string) {
  const m = /^(.*?)\s+(\d+(?:\.\d+)?)\s*([a-z]+)?$/i.exec(s.trim());
  if (!m) return { name: s.trim().toLowerCase(), qty: 0, unit: "" };
  const u = (m[3] ?? "").toLowerCase();
  if (u && !Object.hasOwn(UNIT, u)) return { name: `${m[1]!.trim()} (${u})`.toLowerCase(), qty: +m[2]!, unit: "" };
  const [unit, k] = u ? UNIT[u]! : ["", 1];
  return { name: m[1]!.trim().toLowerCase(), qty: +m[2]! * k, unit };
}

// Week plan lines "Mon: dish; dish", dish lines "Dish: ingredient qty unit, …"; the grocery list sums each ingredient
// over every time a dish appears, merging kg into g and l into ml. Check: dal rice twice + paneer wrap once → toor dal
// 300 g, rice 400 g, onion 3.
const def = calc<Opt>({
  id: "meal-planner-grocery-list",
  name: "Meal Planner + Grocery List",
  category: "Kitchen",
  keywords: ["meal planner", "grocery list", "weekly menu", "shopping list from recipes", "meal prep", "menu planner"],
  about:
    "Plan the week's meals and get one shopping list: each dish's ingredients added up for every time it's on the menu. Copy the list as CSV.",
  options: {
    defaults: {
      plan: "Mon: Dal rice\nTue: Paneer wrap\nWed: Dal rice; Fruit bowl",
      dishes:
        "Dal rice: toor dal 150 g, rice 200 g, onion 1, tomato 2, salt\nPaneer wrap: paneer 200 g, onion 1, wraps 2, curd 100 g\nFruit bowl: banana 2, apple 1, curd 100 g",
    },
    fields: [
      { key: "plan", label: "Week: day: dish; dish", type: "text", multiline: true },
      { key: "dishes", label: "Dishes: dish: ingredient amount unit, …", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const book = new Map<string, ReturnType<typeof ingredient>[]>();
    for (const raw of String(o.dishes ?? "").split("\n")) {
      const l = raw.trim();
      if (!l) continue;
      const i = l.indexOf(":");
      if (i < 1) throw new ToolError(`Dishes: write each as "dish: ingredient amount, …" ("${l.slice(0, 30)}").`);
      book.set(
        l.slice(0, i).trim().toLowerCase(),
        l
          .slice(i + 1)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map(ingredient),
      );
    }
    const count = new Map<string, number>();
    const missing = new Set<string>();
    let meals = 0;
    for (const raw of String(o.plan ?? "").split("\n")) {
      const l = raw.trim();
      if (!l) continue;
      const list = l.includes(":") ? l.slice(l.indexOf(":") + 1) : l;
      for (const d of list
        .split(/;|\+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)) {
        meals++;
        if (book.has(d)) count.set(d, (count.get(d) ?? 0) + 1);
        else missing.add(d);
      }
    }
    if (!meals) throw new ToolError("Add at least one meal to the week.");
    const need = new Map<string, { qty: number; unit: string; bare: boolean }>();
    for (const [dish, times] of count)
      for (const ing of book.get(dish)!) {
        const key = `${ing.name}|${ing.unit}`;
        const cur = need.get(key) ?? { qty: 0, unit: ing.unit, bare: false };
        cur.qty += ing.qty * times;
        cur.bare ||= ing.qty === 0;
        need.set(key, cur);
      }
    const rows = [...need]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [k.split("|")[0]!, v.qty ? show(v.qty, v.unit) : "to taste / as needed"]);
    return {
      primary: { label: "items to buy", value: String(rows.length) },
      rows: [
        ["Meals planned", String(meals)],
        ...(missing.size ? [["Dishes with no ingredients listed", [...missing].join(", ")] as [string, string]] : []),
      ],
      table: { caption: "Grocery list", head: ["Item", "Amount"], rows },
    };
  },
  examples: [
    {
      name: "3 days",
      input: null,
      expect: (o) =>
        o.primary.value === "10" &&
        o.table!.rows.some((r) => r.join() === "toor dal,300 g") &&
        o.table!.rows.some((r) => r.join() === "onion,3") &&
        o.table!.rows.some((r) => r.join() === "curd,200 g"),
    },
    {
      name: "kg and g merge",
      input: null,
      opts: { plan: "Mon: Rice\nTue: Rice", dishes: "Rice: rice 0.6 kg" },
      expect: (o) => o.table!.rows[0]!.join() === "rice,1.2 kg",
    },
    {
      name: "edge: dish not in the book",
      input: null,
      opts: { plan: "Mon: Dal rice; Pizza" },
      expect: (o) => row(o, "Dishes with no ingredients listed") === "pizza",
    },
    { name: "invalid: empty week", input: null, opts: { plan: "" }, error: "at least one meal" },
  ],
});
export default def;
