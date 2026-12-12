import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["power"];

export default unitTool({
  id: "power-converter",
  name: "Power Converter",
  category: "Utilities",
  groups: G,
  about: "Watts, kilowatts, horsepower (mechanical and metric PS), BTU an hour and tons of refrigeration.",
  keywords: ["power converter", "hp to kw", "kw to hp", "watts to btu", "ps to hp", "ton to kw"],
  examples: [
    ex("1 hp is 745.7 W", 1, "hp", "W", 745.6998715822702, G),
    ex("1 ton of AC is 12,000 BTU/h", 1, "TR", "BTUh", 12000, G),
    ex("edge: 100 PS is 98.632 hp", 100, "PS", "hp", 98.6320070619514, G),
  ],
});
