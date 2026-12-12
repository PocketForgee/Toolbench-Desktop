import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["mass"];

export default unitTool({
  id: "weight-converter",
  name: "Weight Converter",
  category: "Utilities",
  groups: G,
  about: "Kilograms, pounds, ounces, stones, carats, tola and more (1 lb = 0.45359237 kg exactly).",
  keywords: ["weight converter", "kg to lbs", "pounds to kg", "grams to ounces", "tola to grams", "stone to kg"],
  examples: [
    ex("1 lb is 0.45359237 kg", 1, "lb", "kg", 0.45359237, G),
    ex("a stone is 14 lb", 1, "st", "lb", 14, G),
    ex("edge: 1 tola is 180 grains", 1, "tola", "gr", 180, G),
  ],
});
