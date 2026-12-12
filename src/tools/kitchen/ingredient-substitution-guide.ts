import type { ToolDef } from "../../core/types";

/** [ingredient (amount), other names, substitutes]. Ratios from King Arthur Baking, USDA and standard cookery references. */
const SUBS: [string, string[], string[]][] = [
  [
    "Buttermilk (1 cup)",
    ["chaas"],
    [
      "1 Tbsp lemon juice or white vinegar, plus milk to make 1 cup; stand 5–10 minutes",
      "3/4 cup plain yogurt + 1/4 cup milk",
    ],
  ],
  ["Baking powder (1 tsp)", [], ["1/4 tsp baking soda + 1/2 tsp cream of tartar"]],
  [
    "Baking soda (1 tsp)",
    ["bicarbonate", "bicarb", "soda bicarb"],
    ["3 tsp baking powder (and leave out any salt); the texture changes slightly"],
  ],
  [
    "Self-raising flour (1 cup / 125 g)",
    ["self rising"],
    ["1 cup all-purpose flour + 1 1/2 tsp baking powder + 1/4 tsp salt"],
  ],
  ["Cake flour (1 cup)", [], ["1 cup all-purpose flour, take out 2 Tbsp, add 2 Tbsp cornstarch; sift twice"]],
  [
    "Egg, for binding (1)",
    ["eggs", "egg replacer"],
    [
      "1 Tbsp ground flaxseed + 3 Tbsp water, rest 5 minutes",
      "1/4 cup applesauce or mashed banana (adds sweetness)",
      "1/4 cup plain yogurt",
    ],
  ],
  [
    "Butter (1 cup / 227 g)",
    ["makhan"],
    [
      "1 cup margarine",
      "3/4 cup + 2 Tbsp vegetable oil, where the recipe uses melted butter",
      "1 cup ghee (no water, so bakes a little richer)",
    ],
  ],
  ["Brown sugar (1 cup)", [], ["1 cup white sugar + 1 Tbsp molasses (light) or 2 Tbsp (dark)"]],
  [
    "Icing / powdered sugar (1 cup)",
    ["confectioners sugar", "powdered sugar"],
    ["1 cup granulated sugar + 1 Tbsp cornstarch, blended until fine"],
  ],
  ["Honey (1 cup)", [], ["1 1/4 cups sugar + 1/4 cup more of the recipe's liquid", "1 cup maple syrup"]],
  ["Sour cream (1 cup)", [], ["1 cup plain Greek yogurt", "1 cup hung curd"]],
  [
    "Heavy cream, not for whipping (1 cup)",
    ["cream", "double cream", "whipping cream"],
    ["3/4 cup milk + 1/4 cup melted butter"],
  ],
  [
    "Milk (1 cup)",
    [],
    ["1/2 cup evaporated milk + 1/2 cup water", "1 cup soy, oat or almond milk", "1/4 cup milk powder + 1 cup water"],
  ],
  [
    "Cornstarch, for thickening (1 Tbsp)",
    ["corn flour", "cornflour"],
    ["2 Tbsp all-purpose flour", "1 Tbsp arrowroot or potato starch"],
  ],
  ["Lemon juice (1 tsp)", ["lime juice"], ["1/2 tsp white or apple cider vinegar", "1 tsp lime juice"]],
  ["Cream of tartar (1/2 tsp)", [], ["1 tsp lemon juice or white vinegar (for egg whites)"]],
  ["Wine, in cooking (1 cup)", ["white wine", "red wine"], ["1 cup stock + 1 Tbsp vinegar or lemon juice"]],
  ["Fresh herbs (1 Tbsp chopped)", ["herbs", "coriander leaves", "basil", "parsley"], ["1 tsp dried herbs"]],
  ["Garlic (1 clove)", ["lehsun"], ["1/8 tsp garlic powder", "1/2 tsp minced garlic from a jar"]],
  ["Onion (1 small, 1/3 cup chopped)", ["pyaz"], ["1 tsp onion powder", "1 Tbsp dried minced onion"]],
  ["Shallot (1)", [], ["3 Tbsp chopped onion + a little garlic"]],
  ["Ginger, fresh (1 Tbsp grated)", ["adrak"], ["1/4 tsp ground ginger"]],
  ["Unsweetened chocolate (1 oz / 28 g)", ["baking chocolate"], ["3 Tbsp cocoa powder + 1 Tbsp butter or oil"]],
  [
    "Semi-sweet chocolate (1 oz / 28 g)",
    ["dark chocolate"],
    ["1/2 oz unsweetened chocolate + 1 Tbsp sugar", "3 Tbsp chocolate chips"],
  ],
  ["Plain yogurt / curd (1 cup)", ["curd", "dahi", "yoghurt"], ["1 cup buttermilk (thinner)", "1 cup sour cream"]],
  ["Mayonnaise, in dressings (1 cup)", ["mayo"], ["1 cup sour cream or plain Greek yogurt"]],
  ["Paneer", ["cottage cheese indian"], ["Firm tofu, pressed for 20 minutes, same weight"]],
  ["Ghee", ["clarified butter"], ["Unsalted butter, same amount (burns at a lower heat)", "Neutral oil, for frying"]],
  ["Tamarind paste (1 Tbsp)", ["imli"], ["1 Tbsp lime juice + 1 tsp brown sugar"]],
  ["Instant yeast (1 tsp / 3 g)", ["yeast", "dry yeast"], ["1 1/4 tsp active dry yeast", "9 g fresh yeast"]],
  [
    "Vanilla extract (1 tsp)",
    ["vanilla essence"],
    ["1/2 vanilla pod, seeds scraped", "1 tsp maple syrup (different flavour)"],
  ],
  ["Allspice (1 tsp)", [], ["1/2 tsp cinnamon + 1/4 tsp nutmeg + 1/4 tsp ground cloves"]],
  [
    "Pumpkin pie spice (1 tsp)",
    ["mixed spice"],
    ["1/2 tsp cinnamon + 1/4 tsp ginger + 1/8 tsp allspice + 1/8 tsp nutmeg"],
  ],
  ["Breadcrumbs (1 cup)", ["panko"], ["1 cup crushed crackers or cornflakes", "3/4 cup rolled oats"]],
  ["Rice vinegar (1 Tbsp)", [], ["1 Tbsp apple cider vinegar + a pinch of sugar"]],
  ["Soy sauce (1 Tbsp)", [], ["1 Tbsp tamari (gluten-free)", "1 Tbsp coconut aminos (less salty)"]],
  ["Mascarpone (1 cup)", [], ["3/4 cup cream cheese + 1/4 cup heavy cream, beaten"]],
  ["Ricotta (1 cup)", [], ["1 cup cottage cheese, blended smooth"]],
  [
    "Corn syrup (1 cup)",
    ["golden syrup"],
    ["1 cup golden syrup", "1 1/4 cups sugar + 1/3 cup water, simmered until syrupy"],
  ],
  [
    "Coconut milk (1 cup)",
    [],
    [
      "1 cup evaporated milk or cream (no coconut flavour)",
      "1/4 cup desiccated coconut blended with 1 cup hot water, strained",
    ],
  ],
];

// Look up an ingredient (or a local name like curd, dahi, maida) and get tested substitutes with amounts; blank input
// lists everything. Checks: "buttermilk" finds the lemon-and-milk trick; "dahi" finds yogurt; "xyz" says so.
const def: ToolDef<string, string, Record<string, never>> = {
  id: "ingredient-substitution-guide",
  name: "Ingredient Substitution Guide",
  category: "Kitchen",
  template: "text",
  keywords: [
    "ingredient substitution",
    "baking substitutes",
    "what can i use instead",
    "buttermilk substitute",
    "egg replacement",
    "cooking swaps",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Out of something? Type the ingredient (buttermilk, egg, baking powder, curd…) for substitutes with exact amounts. Leave it blank to see all 40.",
  options: { defaults: {}, fields: [] },
  async run(text) {
    const q = text.trim().toLowerCase();
    const hit = SUBS.filter(
      ([name, alt]) =>
        !q ||
        [name, ...alt].some(
          (n) => n.toLowerCase().includes(q) || (q.length > 3 && q.includes(n.toLowerCase().split(" (")[0]!)),
        ),
    );
    if (!hit.length)
      return `No substitutes listed for "${text.trim().slice(0, 40)}". Try a simpler name, like "cream" or "egg".`;
    return hit.map(([name, , subs]) => `${name}\n${subs.map((s) => `  • ${s}`).join("\n")}`).join("\n\n");
  },
  examples: [
    {
      name: "buttermilk",
      input: "buttermilk",
      expect: (s) => s.startsWith("Buttermilk (1 cup)") && s.includes("lemon juice or white vinegar"),
    },
    { name: "local name", input: "dahi", expect: (s) => s.startsWith("Plain yogurt / curd") },
    { name: "edge: blank lists all", input: "", expect: (s) => s.split("\n\n").length === 40 },
    { name: "edge: unknown", input: "xyz", expect: (s) => s.startsWith("No substitutes listed") },
  ],
};
export default def;
