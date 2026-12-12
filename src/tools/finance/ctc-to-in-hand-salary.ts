import { calc, row } from "../_lib/calc";
import { amount, D0, d, rate } from "../_lib/fin";
import { D, money0 } from "../_lib/money";
import { FY, incomeTax, STD } from "../_lib/tax-in";

type Opt = { ctc: number; basic: number; pfCap: boolean; grat: boolean; pt: number; bonus: number };

// CTC = gross salary + employer PF (12% of basic, or 1,800 a month when capped at the 15,000 wage ceiling) + gratuity
// provision (4.81% of basic = 15/26 ÷ 12) + variable pay. In hand = gross − employee PF (same as employer) −
// professional tax − income tax (new regime, FY2026-27). Cross-checks: CTC 12 lakh, basic 50%, PF uncapped, no
// gratuity → employer PF 72,000, gross 11,28,000, tax 0 (taxable 10,53,000 under 12 lakh), in hand
// (11,28,000 − 72,000 − 2,400) / 12 = 87,800; capped PF: 21,600 each side; CTC 0 → 0.
const def = calc<Opt>({
  id: "ctc-to-in-hand-salary",
  name: "CTC to In-hand Salary",
  category: "Finance",
  keywords: [
    "ctc to in hand",
    "take home salary",
    "in hand salary india",
    "ctc breakup",
    "salary calculator",
    "net salary",
  ],
  about: `Monthly take-home pay from your CTC: employer and employee PF, gratuity, professional tax and new-regime income tax for ${FY}.`,
  region: "IN",
  options: {
    defaults: { ctc: 1200000, basic: 50, pfCap: false, grat: false, pt: 2400, bonus: 0 },
    fields: [
      { key: "ctc", label: "CTC", type: "number", min: 0, unit: "a year" },
      { key: "basic", label: "Basic", type: "number", min: 10, max: 100, unit: "% of CTC" },
      { key: "pfCap", label: "PF on the 15,000 ceiling only", type: "toggle" },
      { key: "grat", label: "Gratuity is part of CTC", type: "toggle" },
      { key: "pt", label: "Professional tax", type: "number", min: 0, max: 2500, unit: "a year" },
      { key: "bonus", label: "Variable / bonus in CTC", type: "number", min: 0, unit: "a year" },
    ],
  },
  async run(_, o) {
    const ctc = amount(o.ctc, "CTC");
    const basic = ctc.mul(rate(o.basic, "Basic share", 10, 100)).div(100);
    const pf = o.pfCap === true ? D.min(basic, d(180000)).mul(12).div(100) : basic.mul(12).div(100);
    const grat = o.grat === true ? basic.mul(4.81).div(100) : d(0);
    const bonus = amount(o.bonus, "Variable pay");
    const gross = D0(ctc.minus(pf).minus(grat).minus(bonus));
    const pt = D.min(amount(o.pt, "Professional tax"), d(2500));
    const tax = incomeTax(D0(gross.minus(D.min(gross, d(STD.new))).minus(pt)), "new").total;
    const inHand = D0(gross.minus(pf).minus(pt).minus(tax));
    return {
      primary: { label: "in hand a month", value: money0(inHand.div(12)) },
      rows: [
        ["In hand a year", money0(inHand)],
        ["Gross salary", money0(gross)],
        ["Employer PF", money0(pf)],
        ["Your PF", money0(pf)],
        ["Gratuity provision", money0(grat)],
        ["Variable pay (paid separately)", money0(bonus)],
        ["Professional tax", money0(pt)],
        ["Income tax (new regime)", money0(tax)],
      ],
    };
  },
  examples: [
    {
      name: "12 lakh CTC, basic 50%",
      input: null,
      expect: (o) => o.primary.value === "87,800" && row(o, "Income tax (new regime)") === "0",
    },
    {
      name: "PF capped at the ceiling",
      input: null,
      opts: { pfCap: true },
      expect: (o) => row(o, "Employer PF") === "21,600",
    },
    {
      name: "25 lakh CTC pays tax",
      input: null,
      opts: { ctc: 2500000, grat: true },
      expect: (o) => Number(row(o, "Income tax (new regime)")!.replace(/,/g, "")) > 0,
    },
    { name: "edge: CTC 0", input: null, opts: { ctc: 0 }, expect: (o) => o.primary.value === "0" },
    { name: "invalid: basic 5%", input: null, opts: { basic: 5 }, error: "Basic share" },
  ],
});
export default def;
