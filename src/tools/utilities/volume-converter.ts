import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["volume"];

export default unitTool({
  id: "volume-converter",
  name: "Volume Converter",
  category: "Utilities",
  groups: G,
  about: "Litres, millilitres, US and UK gallons and pints, cups, cubic feet and oil barrels.",
  keywords: [
    "volume converter",
    "litres to gallons",
    "ml to oz",
    "cups to ml",
    "gallon to litre",
    "cubic feet to litres",
  ],
  examples: [
    ex("a US gallon is 3.785411784 L", 1, "gal", "l", 3.785411784, G),
    ex("a UK gallon is 1.20095 US gallons", 1, "ukgal", "gal", 1.200949925480136, G),
    ex("edge: an oil barrel is 42 US gallons", 1, "bbl", "gal", 42, G),
  ],
});
