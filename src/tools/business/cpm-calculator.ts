import { ratioTool } from "../_lib/ratio";

// CPM = cost ÷ impressions × 1,000. Cross-checks: 500 on 250,000 impressions → 2.00; budget at CPM 4 for 1,000,000
// impressions → 4,000.00; 1,200 at CPM 3 buys 400,000 impressions.
export default ratioTool({
  id: "cpm-calculator",
  name: "CPM Calculator",
  keywords: ["cpm calculator", "cost per mille", "cost per thousand impressions", "ad cost", "media buying", "rpm"],
  about: "Cost per thousand impressions from spend and impressions, or the budget or reach a CPM gives you.",
  top: { key: "top", label: "Cost", money: true },
  bottom: { key: "bottom", label: "Impressions" },
  rate: { label: "CPM", per: 1000, unit: "per 1,000" },
  defaults: { top: 500, bottom: 250000, rate: 4 },
  examples: [
    { name: "500 on 250,000 impressions", input: null, expect: (o) => o.primary.value === "2.00" },
    {
      name: "budget for 1M at CPM 4",
      input: null,
      opts: { find: "top", bottom: 1000000 },
      expect: (o) => o.primary.value === "4,000.00",
    },
    {
      name: "edge: reach from a budget",
      input: null,
      opts: { find: "bottom", top: 1200, rate: 3 },
      expect: (o) => o.primary.value === "400,000",
    },
    { name: "invalid: CPM 0", input: null, opts: { find: "bottom", rate: 0 }, error: "more than 0" },
  ],
});
