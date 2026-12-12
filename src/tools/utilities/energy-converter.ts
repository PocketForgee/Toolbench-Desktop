import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["energy"];

export default unitTool({
  id: "energy-converter",
  name: "Energy Converter",
  category: "Utilities",
  groups: G,
  about: "Joules, calories, kilocalories (food Calories), kWh (electricity units), BTU, therms and electronvolts.",
  keywords: ["energy converter", "kwh to joules", "calories to kj", "btu to kwh", "kcal to kj", "joule converter"],
  examples: [
    ex("1 kWh is 3.6 MJ", 1, "kWh", "MJ", 3.6, G),
    ex("a food Calorie is 4.184 kJ", 1, "kcal", "kJ", 4.184, G),
    ex("edge: 1 eV is 1.602176634 × 10⁻¹⁹ J", 1, "eV", "J", 1.602176634e-19, G),
  ],
});
