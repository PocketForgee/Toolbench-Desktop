import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["temperature"];

export default unitTool({
  id: "temperature-converter",
  name: "Temperature Converter",
  category: "Utilities",
  groups: G,
  about: "Celsius, Fahrenheit, Kelvin and Rankine, with a check for absolute zero.",
  keywords: ["celsius to fahrenheit", "fahrenheit to celsius", "kelvin", "temperature converter", "c to f", "f to c"],
  examples: [
    ex("water boils at 212 °F", 100, "C", "F", 212, G),
    ex("98.6 °F is 37 °C", 98.6, "F", "C", 37, G),
    ex("edge: absolute zero is 0 K and 0 °R", 0, "K", "R", 0, G),
  ],
});
