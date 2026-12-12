import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, rate } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { amount: number; r: number; mode: string; split: string };

// Add: tax = net × r; gross = net + tax. Remove (tax-inclusive price): net = gross / (1 + r). India GST within a state
// splits equally into CGST + SGST; between states it is IGST. Cross-checks: 1,000 + 18% → 1,180 (CGST 90 + SGST 90);
// 1,180 incl. 18% → 1,000; UK VAT 20%: 120 incl. → 100 + 20.
const def = calc<Opt>({
  id: "vat-gst-sales-tax",
  name: "VAT / GST / Sales Tax",
  category: "Finance",
  keywords: ["gst calculator", "vat calculator", "sales tax", "add gst", "remove gst", "cgst sgst igst"],
  about:
    "Add tax to a price or take it out of a tax-inclusive price, at any rate: GST with the CGST/SGST or IGST split, VAT or US sales tax.",
  region: "IN",
  options: {
    defaults: { amount: 1000, r: 18, mode: "add", split: "intra" },
    fields: [
      { key: "amount", label: "Amount", type: "number", min: 0 },
      { key: "r", label: "Tax rate", type: "number", min: 0, max: 100, step: 0.25, unit: "%" },
      {
        key: "mode",
        label: "The amount",
        type: "segmented",
        choices: [
          ["add", "excludes tax"],
          ["remove", "includes tax"],
        ],
      },
      {
        key: "split",
        label: "GST split",
        type: "segmented",
        choices: [
          ["intra", "CGST + SGST"],
          ["inter", "IGST"],
          ["none", "No split"],
        ],
      },
    ],
  },
  async run(_, o) {
    const a = amount(o.amount, "Amount");
    const r = rate(o.r, "Tax rate", 0, 100).div(100);
    if (o.mode !== "add" && o.mode !== "remove") throw new ToolError("Pick whether the amount includes tax.");
    const net = o.mode === "add" ? a : a.div(r.plus(1));
    const tax = net.mul(r);
    const half = tax.div(2);
    return {
      primary: {
        label: o.mode === "add" ? "with tax" : "before tax",
        value: money(o.mode === "add" ? net.plus(tax) : net),
      },
      rows: [
        ["Tax", money(tax)],
        ...(o.split === "intra"
          ? [
              ["CGST", money(half)],
              ["SGST", money(half)],
            ]
          : o.split === "inter"
            ? [["IGST", money(tax)]]
            : []),
        ["Before tax", money(net)],
        ["With tax", money(net.plus(tax))],
      ] as [string, string][],
    };
  },
  examples: [
    {
      name: "1,000 + 18% GST",
      input: null,
      expect: (o) => o.primary.value === "1,180.00" && row(o, "CGST") === "90.00" && row(o, "SGST") === "90.00",
    },
    {
      name: "take 18% out of 1,180",
      input: null,
      opts: { amount: 1180, mode: "remove", split: "inter" },
      expect: (o) => o.primary.value === "1,000.00" && row(o, "IGST") === "180.00",
    },
    {
      name: "UK VAT out of 120",
      input: null,
      opts: { amount: 120, r: 20, mode: "remove", split: "none" },
      expect: (o) => o.primary.value === "100.00" && row(o, "Tax") === "20.00",
    },
    { name: "edge: 0% tax", input: null, opts: { r: 0 }, expect: (o) => o.primary.value === "1,000.00" },
    { name: "invalid: 150%", input: null, opts: { r: 150 }, error: "Tax rate" },
  ],
});
export default def;
