import { ratioTool } from "../_lib/ratio";

// CPC = cost ÷ clicks. Cross-checks: 500 for 1,000 clicks → 0.50; 2,000 clicks at 0.75 → 1,500.00; 900 at 1.80 →
// 500 clicks.
export default ratioTool({
  id: "cpc-calculator",
  name: "CPC Calculator",
  keywords: ["cpc calculator", "cost per click", "ppc cost", "google ads cpc", "click cost", "ad spend per click"],
  about: "Cost per click from ad spend and clicks, or the budget or clicks a CPC gives you.",
  top: { key: "top", label: "Cost", money: true },
  bottom: { key: "bottom", label: "Clicks" },
  rate: { label: "CPC", per: 1, unit: "per click" },
  defaults: { top: 500, bottom: 1000, rate: 0.75 },
  examples: [
    { name: "500 for 1,000 clicks", input: null, expect: (o) => o.primary.value === "0.50" },
    {
      name: "budget for 2,000 clicks at 0.75",
      input: null,
      opts: { find: "top", bottom: 2000 },
      expect: (o) => o.primary.value === "1,500.00",
    },
    {
      name: "edge: clicks from a budget",
      input: null,
      opts: { find: "bottom", top: 900, rate: 1.8 },
      expect: (o) => o.primary.value === "500",
    },
    { name: "invalid: 0 clicks", input: null, opts: { bottom: 0 }, error: "more than 0" },
  ],
});
