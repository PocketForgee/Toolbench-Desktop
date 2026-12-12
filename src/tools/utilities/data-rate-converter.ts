import { ex, unitTool } from "../_lib/unit-tool";

// Factors: src/tools/_lib/units.ts (NIST SP 811 / BIPM SI Brochure; regional units say their source there).
const G = ["datarate"];

export default unitTool({
  id: "data-rate-converter",
  name: "Data Rate Converter",
  category: "Utilities",
  groups: G,
  about: "Mbps, MB/s, Gbps and more: see what an internet plan means in download speed.",
  keywords: [
    "mbps to mb/s",
    "internet speed",
    "data rate converter",
    "gbps",
    "bandwidth converter",
    "megabits to megabytes",
  ],
  examples: [
    ex("100 Mbps is 12.5 MB/s", 100, "Mbps", "MBps", 12.5, G),
    ex("1 Gbps is 1,000 Mbps", 1, "Gbps", "Mbps", 1000, G),
    ex("edge: 1 MiB/s is 8.388608 Mbps", 1, "MiBps", "Mbps", 8.388608, G),
  ],
});
