import { ToolError } from "../../core/types";
import { colorOf, PRINT_FIELDS, PT, str, textH, type Design, type El } from "../_lib/design";
import { inkOn } from "../_lib/graphic";
import { makerTool } from "../_lib/maker";

type Opt = {
  title: string;
  meta: string;
  ingredients: string;
  steps: string;
  note: string;
  color: string;
  size: string;
  print: string;
};

const SIZES: Record<string, [number, number]> = { "6x4": [152.4, 101.6], "7x5": [177.8, 127], a5: [210, 148] };

const listOf = (s: unknown) =>
  str(s, 4000)
    .split("\n")
    .map((l) => l.trim().replace(/^([-*•]|\d+[.)])\s*/, ""))
    .filter(Boolean);

/** How many lines of `size` points fit in `h` mm. */
const fit = (h: number, size: number) => Math.max(1, Math.floor(h / (size * 1.32 * PT)));

export function recipeCard(o: Opt): Design {
  const [W, H] = Object.hasOwn(SIZES, String(o.size)) ? SIZES[String(o.size)]! : SIZES["6x4"]!;
  const c = colorOf(o.color, "#b45309");
  const title = str(o.title, 80);
  if (!title) throw new ToolError("Add the recipe's name.");
  const ing = listOf(o.ingredients);
  const steps = listOf(o.steps);
  if (!ing.length && !steps.length) throw new ToolError("Add the ingredients or the steps, one per line.");
  const k = W / 152.4;
  const m = 6 * k;
  const size = 7.5 * k;
  const els: El[] = [{ t: "rect", x: 0, y: 0, w: W, h: 14 * k, fill: c }];
  els.push({
    t: "text",
    x: m,
    y: 3.6 * k,
    w: W - 2 * m,
    text: title,
    size: 14 * k,
    bold: true,
    color: inkOn(c),
    max: 1,
  });
  let y = 17 * k;
  const meta = str(o.meta, 200);
  if (meta) {
    const e = { t: "text" as const, x: m, y, w: W - 2 * m, text: meta, size: 7 * k, color: "#5d5869", max: 1 };
    els.push(e);
    y += textH(e) + 2 * k;
  }
  const note = str(o.note, 300);
  const noteH = note ? 2 * 7 * k * 1.32 * PT + 2 * k : 0;
  const bottom = H - m - noteH;
  const lw = (W - 2 * m) * 0.36;
  const rx = m + lw + 5 * k;
  const rw = W - m - rx;
  const head = (x: number, w: number, text: string) =>
    els.push({ t: "text", x, y, w, text, size: 8.5 * k, bold: true, color: c, max: 1 });
  head(m, lw, "Ingredients");
  head(rx, rw, "Method");
  const top = y + 5.5 * k;
  els.push({ t: "line", x: rx - 2.5 * k, y: top - 1, w: 0, h: bottom - top, stroke: "#e0dbe6", sw: 0.5 });
  els.push({
    t: "text",
    x: m,
    y: top,
    w: lw,
    text: ing.map((l) => `• ${l}`).join("\n"),
    size,
    max: fit(bottom - top, size),
  });
  els.push({
    t: "text",
    x: rx,
    y: top,
    w: rw,
    text: steps.map((l, i) => `${i + 1}. ${l}`).join("\n"),
    size,
    max: fit(bottom - top, size),
  });
  if (note)
    els.push({
      t: "text",
      x: m,
      y: H - m - noteH + 2 * k,
      w: W - 2 * m,
      text: note,
      size: 7 * k,
      color: "#5d5869",
      max: 2,
    });
  return { w: W, h: H, bg: "#ffffff", els };
}

export default makerTool<Opt>({
  id: "recipe-card-maker",
  name: "Recipe Card Maker",
  category: "Kitchen",
  keywords: ["recipe card", "printable recipe", "recipe template", "family recipe card", "index card recipe"],
  about:
    "Turn a recipe into a printable card: the name, servings and times, ingredients on the left and numbered steps on the right, at 6 × 4 in, 7 × 5 in or A5. Long lists are cut with “…” so they never spill off the card.",
  options: {
    defaults: {
      title: "Masala Chai",
      meta: "Serves 2 · Prep 2 min · Cook 8 min",
      ingredients:
        "1 cup water\n1 cup milk\n2 tsp black tea\n2 tsp sugar\n2 green cardamom, crushed\n1 cm ginger, grated",
      steps:
        "Boil the water with the ginger and cardamom for 2 minutes.\nAdd the tea and simmer for 1 minute.\nPour in the milk and sugar and bring back to the boil.\nSimmer for 2 minutes, then strain into cups.",
      note: "Tip: add a pinch of black pepper on cold days.",
      color: "#b45309",
      size: "6x4",
      print: "plain",
    },
    fields: [
      { key: "title", label: "Recipe", type: "text" },
      { key: "meta", label: "Serves and times", type: "text" },
      { key: "ingredients", label: "Ingredients, one per line", type: "text", multiline: true },
      { key: "steps", label: "Steps, one per line", type: "text", multiline: true },
      { key: "note", label: "Note", type: "text" },
      { key: "color", label: "Colour", type: "color" },
      {
        key: "size",
        label: "Size",
        type: "segmented",
        choices: [
          ["6x4", "6 × 4 in"],
          ["7x5", "7 × 5 in"],
          ["a5", "A5"],
        ],
      },
      ...PRINT_FIELDS,
    ],
  },
  designs: (o) => [recipeCard(o)],
  file: (o) => `Recipe ${str(o.title, 60)}`,
  examples: [
    {
      name: "chai",
      input: null,
      expect: (s) => s.includes("Masala Chai") && s.includes("• 1 cup water") && s.includes("1. Boil"),
    },
    {
      name: "edge: numbered input isn't numbered twice",
      input: null,
      opts: { steps: "1. Mix\n2) Bake" },
      expect: (s) => s.includes("2. Bake") && !s.includes("1. 1."),
    },
    {
      name: "invalid: nothing to cook",
      input: null,
      opts: { ingredients: "", steps: "" },
      error: "ingredients or the steps",
    },
  ],
});
