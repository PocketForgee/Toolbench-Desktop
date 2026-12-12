import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["land"];

export default unitTool({
  id: "land-area-converter-bigha-gaj-acre-hectare",
  name: "Land Area Converter (Bigha/Gaj/Acre/Hectare)",
  category: "Home & DIY",
  groups: G,
  about:
    "Bigha, biswa, katha, kanal, marla, guntha, cent, gaj, acres and hectares. A bigha is a different size in each state, so each one says where it applies.",
  keywords: [
    "bigha to acre",
    "gaj to square feet",
    "bigha to sq ft",
    "marla to sq ft",
    "guntha to acre",
    "land converter",
  ],
  examples: [
    ex("1 acre is 4,840 gaj", 1, "ac", "gaj", 4840, G),
    ex("1 UP bigha is 20 biswa", 1, "bighaUP", "biswaUP", 20, G),
    ex("edge: 1 kanal is 20 marla", 1, "kanal", "marla", 20, G),
  ],
});
