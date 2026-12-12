import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["speed"];

export default unitTool({
  id: "speed-converter",
  name: "Speed Converter",
  category: "Utilities",
  groups: G,
  about: "km/h, mph, metres a second, knots, feet a second and the speed of light.",
  keywords: ["speed converter", "kmph to mph", "mph to kmh", "knots to kmh", "m/s to km/h", "speed units"],
  examples: [
    ex("100 km/h is 62.1371 mph", 100, "kmh", "mph", 62.13711922373339, G),
    ex("a knot is 1.852 km/h", 1, "kn", "kmh", 1.852, G),
    ex("edge: 1 m/s is 3.6 km/h", 1, "mps", "kmh", 3.6, G),
  ],
});
