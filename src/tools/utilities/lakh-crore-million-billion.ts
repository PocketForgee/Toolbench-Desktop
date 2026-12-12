import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["number"];

export default unitTool({
  id: "lakh-crore-million-billion",
  name: "Lakh/Crore ↔ Million/Billion",
  category: "Utilities",
  groups: G,
  about: "Turns lakh, crore, arab and kharab into thousand, million, billion and trillion, and back.",
  keywords: [
    "lakh to million",
    "crore to billion",
    "million to lakh",
    "indian numbering",
    "billion to crore",
    "arab kharab",
  ],
  examples: [
    ex("1 crore is 10 million", 1, "crore", "million", 10, G),
    ex("10 lakh is 1 million", 10, "lakh", "million", 1, G),
    ex("edge: 1 billion is 100 crore", 1, "billion", "crore", 100, G),
  ],
});
