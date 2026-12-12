import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["pressure"];

export default unitTool({
  id: "pressure-converter",
  name: "Pressure Converter",
  category: "Utilities",
  groups: G,
  about: "Pascals, bar, psi, atmospheres, mmHg, inHg and kgf/cm², for tyres, weather and gauges.",
  keywords: ["pressure converter", "psi to bar", "bar to psi", "kpa to psi", "mmhg", "tyre pressure"],
  examples: [
    ex("1 atm is 101,325 Pa", 1, "atm", "Pa", 101325, G),
    ex("32 psi is 2.2063 bar", 32, "psi", "bar", 2.2063223338138753, G),
    ex("edge: 760 Torr is 1 atm", 760, "torr", "atm", 1, G),
  ],
});
