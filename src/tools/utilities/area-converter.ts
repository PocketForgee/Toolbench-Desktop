import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["area"];

export default unitTool({
  id: "area-converter",
  name: "Area Converter",
  category: "Utilities",
  groups: G,
  about: "Square metres, square feet, acres, hectares, square miles and more.",
  keywords: [
    "area converter",
    "sq ft to sq m",
    "acre to hectare",
    "square feet to square meters",
    "hectare to acre",
    "area units",
  ],
  examples: [
    ex("1 acre is 4,046.8564224 m²", 1, "ac", "m2", 4046.8564224, G),
    ex("a hectare is 2.4710538 acres", 1, "ha", "ac", 2.471053814671653, G),
    ex("edge: 1 ft² is 144 in²", 1, "ft2", "in2", 144, G),
  ],
});
