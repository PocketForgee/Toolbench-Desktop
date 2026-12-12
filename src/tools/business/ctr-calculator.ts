import { row } from "../_lib/calc";
import { ratioTool } from "../_lib/ratio";

// CTR = clicks ÷ impressions × 100. Cross-checks: 120 clicks on 10,000 impressions → 1.20%; 2% of 50,000 → 1,000
// clicks; 300 clicks at 1.5% → 20,000 impressions.
export default ratioTool({
  id: "ctr-calculator",
  name: "CTR Calculator",
  keywords: [
    "ctr calculator",
    "click through rate",
    "clicks per impression",
    "ad ctr",
    "email click rate",
    "search ctr",
  ],
  about: "Click-through rate from clicks and impressions, or the clicks or impressions you need for a target CTR.",
  top: { key: "top", label: "Clicks" },
  bottom: { key: "bottom", label: "Impressions" },
  rate: { label: "CTR", per: 100, unit: "%" },
  defaults: { top: 120, bottom: 10000, rate: 2 },
  examples: [
    { name: "120 clicks, 10,000 impressions", input: null, expect: (o) => o.primary.value === "1.2%" },
    {
      name: "clicks at 2% of 50,000",
      input: null,
      opts: { find: "top", bottom: 50000 },
      expect: (o) => o.primary.value === "1,000",
    },
    {
      name: "edge: impressions for 300 clicks at 1.5%",
      input: null,
      opts: { find: "bottom", top: 300, rate: 1.5 },
      expect: (o) => o.primary.value === "20,000" && row(o, "Clicks") === "300",
    },
    { name: "invalid: 0 impressions", input: null, opts: { bottom: 0 }, error: "more than 0" },
  ],
});
