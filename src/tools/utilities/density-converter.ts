import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["density"];

export default unitTool({
  id: "density-converter",
  name: "Density Converter",
  category: "Utilities",
  groups: G,
  about: "kg/m³, g/cm³, kg/L, lb/ft³ and lb per US gallon.",
  keywords: ["density converter", "g/cm3 to kg/m3", "lb/ft3", "specific gravity", "kg/l", "density units"],
  examples: [
    ex("water: 1 g/cm³ is 1,000 kg/m³", 1, "gcm3", "kgm3", 1000, G),
    ex("1 g/cm³ is 62.428 lb/ft³", 1, "gcm3", "lbft3", 62.42796057614462, G),
    ex("edge: 1 kg/L is 8.3454 lb per US gallon", 1, "kgl", "lbgal", 8.345404452196, G),
  ],
});
