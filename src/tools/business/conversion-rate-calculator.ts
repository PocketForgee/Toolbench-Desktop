import { row } from "../_lib/calc";
import { ratioTool } from "../_lib/ratio";

// Conversion rate = conversions ÷ visitors × 100. Cross-checks: 50 of 2,000 → 2.5%, 1 in 40; 3% of 12,000 → 360;
// 90 sales at 1.5% need 6,000 visitors.
export default ratioTool({
  id: "conversion-rate-calculator",
  name: "Conversion Rate Calculator",
  keywords: [
    "conversion rate",
    "cvr calculator",
    "sales conversion",
    "signup rate",
    "visitors to customers",
    "landing page conversion",
  ],
  about: "Conversion rate from conversions and visitors, or the conversions or traffic a target rate means.",
  top: { key: "top", label: "Conversions" },
  bottom: { key: "bottom", label: "Visitors" },
  rate: { label: "Conversion rate", per: 100, unit: "%" },
  defaults: { top: 50, bottom: 2000, rate: 3 },
  extra: (t, b) => (t > 0 ? [["One in", Math.round(b / t).toLocaleString("en-US")]] : []),
  examples: [
    { name: "50 of 2,000", input: null, expect: (o) => o.primary.value === "2.5%" && row(o, "One in") === "40" },
    {
      name: "3% of 12,000",
      input: null,
      opts: { find: "top", bottom: 12000 },
      expect: (o) => o.primary.value === "360",
    },
    {
      name: "edge: traffic for 90 sales at 1.5%",
      input: null,
      opts: { find: "bottom", top: 90, rate: 1.5 },
      expect: (o) => o.primary.value === "6,000",
    },
    { name: "invalid: no visitors", input: null, opts: { bottom: 0 }, error: "more than 0" },
  ],
});
