import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["length"];

export default unitTool({
  id: "length-converter",
  name: "Length Converter",
  category: "Utilities",
  groups: G,
  about:
    "Metres, feet, inches, miles, nautical miles and more, using exact international definitions (1 inch = 2.54 cm).",
  keywords: ["length converter", "cm to inches", "feet to metres", "km to miles", "mm to inch", "height converter"],
  examples: [
    ex("1 inch is exactly 2.54 cm", 1, "in", "cm", 2.54, G),
    ex("a mile is 1,609.344 m", 1, "mi", "m", 1609.344, G),
    ex("edge: a light-year is 9,460,730,472,580.8 km", 1, "ly", "km", 9460730472580.8, G),
  ],
});
