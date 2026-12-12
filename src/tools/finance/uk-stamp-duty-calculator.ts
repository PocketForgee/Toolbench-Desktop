import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, d } from "../_lib/fin";
import { D, money, pct } from "../_lib/money";

type Opt = { price: number; buyer: string; abroad: boolean };

// SDLT, residential, England and Northern Ireland, from 1 April 2025 (GOV.UK). Bands: 0% to £125,000, 2% to £250,000,
// 5% to £925,000, 10% to £1.5m, 12% above. First-time buyers: 0% to £300,000, 5% to £500,000, no relief above
// £500,000. Additional homes: +5% on every band. Non-UK residents: +2%. Scotland (LBTT) and Wales (LTT) differ.
// Cross-checks (HMRC SDLT calculator): £300,000 → £5,000; first-time £450,000 → £7,500; additional £500,000 →
// £40,000; £1,000,000 → £43,750.
const STD: [number, number][] = [
  [125000, 0],
  [250000, 2],
  [925000, 5],
  [1500000, 10],
  [Infinity, 12],
];
const FTB: [number, number][] = [
  [300000, 0],
  [500000, 5],
];

const def = calc<Opt>({
  id: "uk-stamp-duty-calculator",
  name: "UK Stamp Duty Calculator",
  category: "Finance",
  keywords: [
    "stamp duty",
    "sdlt",
    "first time buyer stamp duty",
    "second home stamp duty",
    "uk property tax",
    "house purchase tax",
  ],
  about:
    "Stamp Duty Land Tax on a home in England or Northern Ireland, band by band: standard, first-time buyer relief, additional homes and the non-resident surcharge.",
  region: "UK",
  options: {
    defaults: { price: 300000, buyer: "home", abroad: false },
    fields: [
      { key: "price", label: "Price", type: "number", min: 0 },
      {
        key: "buyer",
        label: "Buying",
        type: "segmented",
        choices: [
          ["home", "Home"],
          ["first", "First home"],
          ["extra", "Additional home"],
        ],
      },
      { key: "abroad", label: "Buyer lives outside the UK", type: "toggle" },
    ],
  },
  async run(_, o) {
    const price = amount(o.price, "Price");
    if (!["home", "first", "extra"].includes(o.buyer)) throw new ToolError("Pick what you're buying.");
    const ftb = o.buyer === "first" && price.lte(500000);
    const extra = (o.buyer === "extra" ? 5 : 0) + (o.abroad === true ? 2 : 0);
    let low = 0;
    let tax = d(0);
    const rows: string[][] = [];
    for (const [up, r] of ftb ? FTB : STD) {
      if (price.lte(low)) break;
      const part = D.min(price, d(up === Infinity ? price.toNumber() : up)).minus(low);
      const t = part.mul(r + extra).div(100);
      rows.push([`£${money(low)} to ${up === Infinity ? "above" : `£${money(up)}`}`, `${r + extra}%`, `£${money(t)}`]);
      tax = tax.plus(t);
      low = up;
    }
    return {
      primary: { label: "stamp duty", value: `£${money(tax)}` },
      rows: [
        ["Effective rate", price.isZero() ? "0.00%" : pct(tax.div(price).mul(100))],
        [
          "Rates used",
          ftb ? "first-time buyer relief" : o.buyer === "first" ? "standard (relief ends above £500,000)" : "standard",
        ],
        ...(extra ? [["Surcharge on every band", `+${extra}%`]] : []),
      ] as [string, string][],
      table: { caption: "Band by band", head: ["Band", "Rate", "Tax"], rows },
    };
  },
  examples: [
    { name: "£300,000 home", input: null, expect: (o) => o.primary.value === "£5,000.00" },
    {
      name: "first home £450,000",
      input: null,
      opts: { price: 450000, buyer: "first" },
      expect: (o) => o.primary.value === "£7,500.00",
    },
    {
      name: "additional home £500,000",
      input: null,
      opts: { price: 500000, buyer: "extra" },
      expect: (o) => o.primary.value === "£40,000.00",
    },
    {
      name: "£1,000,000 home",
      input: null,
      opts: { price: 1000000 },
      expect: (o) => o.primary.value === "£43,750.00" && row(o, "Effective rate") === "4.38%",
    },
    {
      name: "edge: first-time over £500,000 loses relief",
      input: null,
      opts: { price: 510000, buyer: "first" },
      expect: (o) => o.primary.value === "£15,500.00",
    },
    { name: "invalid: negative price", input: null, opts: { price: -1 }, error: "Price" },
  ],
});
export default def;
