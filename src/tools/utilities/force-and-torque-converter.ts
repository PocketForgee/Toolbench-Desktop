import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["force", "torque"];

export default unitTool({
  id: "force-and-torque-converter",
  name: "Force & Torque Converter",
  category: "Utilities",
  groups: G,
  about: "Force (newtons, kilogram-force, pound-force) and torque (N·m, kgf·m, lbf·ft) for bolts, engines and physics.",
  keywords: ["torque converter", "nm to lb ft", "newton to kgf", "lbf to newton", "kgf m to nm", "force converter"],
  examples: [
    ex("1 kgf is 9.80665 N", 1, "kgf", "N", 9.80665, G),
    ex("100 N·m is 73.756 lbf·ft", 100, "Nm", "lbfft", 73.75621492772653, G),
    ex("edge: 12 lbf·in is 1 lbf·ft", 12, "lbfin", "lbfft", 1, G),
  ],
});
