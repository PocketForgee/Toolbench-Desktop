import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { parseDate } from "../_lib/dates";
import { xirr } from "../_lib/fin";
import { money, pct } from "../_lib/money";

type Opt = { flows: string };

// Excel XIRR: the rate r where Σ cᵢ / (1+r)^((dᵢ − d₀)/365) = 0. Cross-checks: Microsoft's XIRR example
// (−10,000 on 2008-01-01; 2,750, 4,250, 3,250, 2,750) → 37.34%; −10,000 then +11,000 a 365-day year later → 10.00%;
// all money in and nothing back has no rate.
const def = calc<Opt>({
  id: "xirr-calculator",
  name: "XIRR Calculator",
  category: "Finance",
  keywords: ["xirr", "irregular cash flows", "mutual fund returns", "annualised return", "sip return", "excel xirr"],
  about:
    "The yearly return on money paid in and taken out on different dates, like Excel's XIRR: for SIPs, irregular investments and redemptions.",
  options: {
    defaults: { flows: "2008-01-01, -10000\n2008-03-01, 2750\n2008-10-30, 4250\n2009-02-15, 3250\n2009-04-01, 2750" },
    fields: [{ key: "flows", label: "One a line: date, amount (money in is negative)", type: "text", multiline: true }],
  },
  async run(_, o) {
    const lines = String(o.flows ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) throw new ToolError("Enter at least two lines: date, amount.");
    if (lines.length > 2000) throw new ToolError("Enter up to 2,000 cash flows.");
    const flows = lines.map((l) => {
      const [ds, cs] = l.split(/[,;\t]/).map((x) => x.trim());
      const c = Number((cs ?? "").replace(/[\s₹$£€]/g, ""));
      if (!Number.isFinite(c) || Math.abs(c) > 1e13) throw new ToolError(`"${l.slice(0, 40)}": write date, amount.`);
      return { t: parseDate(ds, "date"), c };
    });
    if (!flows.some((f) => f.c < 0) || !flows.some((f) => f.c > 0))
      throw new ToolError("Needs money both in (negative) and out (positive).");
    const r = xirr(flows);
    if (r === null) throw new ToolError("No rate fits these cash flows.");
    const paid = flows.filter((f) => f.c < 0).reduce((s, f) => s - f.c, 0);
    const got = flows.filter((f) => f.c > 0).reduce((s, f) => s + f.c, 0);
    return {
      primary: { label: "a year (XIRR)", value: pct(r * 100) },
      rows: [
        ["Paid in", money(paid)],
        ["Got back", money(got)],
        ["Gain", money(got - paid)],
      ],
    };
  },
  examples: [
    { name: "Microsoft's XIRR example", input: null, expect: (o) => o.primary.value === "37.34%" },
    {
      name: "10% over one year",
      input: null,
      opts: { flows: "2025-01-01, -10000\n2026-01-01, 11000" },
      expect: (o) => o.primary.value === "10.00%" && row(o, "Gain") === "1,000.00",
    },
    {
      name: "edge: a loss",
      input: null,
      opts: { flows: "2025-01-01, -10000\n2026-01-01, 9000" },
      expect: (o) => o.primary.value === "−10.00%",
    },
    {
      name: "invalid: only money in",
      input: null,
      opts: { flows: "2025-01-01, -100\n2025-06-01, -100" },
      error: "both in",
    },
  ],
});
export default def;
