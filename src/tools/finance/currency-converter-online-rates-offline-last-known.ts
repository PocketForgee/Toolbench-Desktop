import type { ToolDef } from "../../core/types";

// A studio: src/studios/money/Currency.tsx; rates in src/studios/money/fx.ts.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "currency-converter-online-rates-offline-last-known",
  name: "Currency Converter (online rates, offline last-known)",
  category: "Finance",
  template: "studio",
  studio: () => import("../../studios/money/Currency"),
  keywords: [
    "currency converter",
    "exchange rate",
    "forex",
    "usd to inr",
    "dollar to rupee",
    "euro to dollar",
    "money converter",
    "fx rates",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  online: true,
  about:
    "Convert between 30 currencies with the European Central Bank's daily reference rates. It works offline with the last rates it fetched; tap Update rates when you have internet.",
  run: async () => null,
  examples: [
    { name: "100 USD to INR with the shipped rates", input: null },
    { name: "edge: works offline with the last rates", input: null },
    { name: "invalid: an amount that isn't a number shows no result", input: null },
  ],
};
export default def;
