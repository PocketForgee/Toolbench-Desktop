import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["data"];

export default unitTool({
  id: "bytes-converter",
  name: "Bytes Converter",
  category: "Utilities",
  groups: G,
  about: "Bits, bytes, KB, MB, GB, TB (powers of 1,000) and KiB, MiB, GiB, TiB (powers of 1,024), side by side.",
  keywords: ["bytes converter", "mb to gb", "gb to mb", "kib vs kb", "bits to bytes", "file size converter"],
  examples: [
    ex("1 GiB is 1,073,741,824 bytes", 1, "GiB", "B", 1073741824, G),
    ex("1 GB is 0.9313 GiB", 1, "GB", "GiB", 0.9313225746154785, G),
    ex("edge: 1 byte is 8 bits", 1, "B", "b", 8, G),
  ],
});
