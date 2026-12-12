// India income tax, FY2026-27 (AY 2027-28). Budget 2026 left the slabs of Finance Act 2025 unchanged (Income-tax
// Act 2025 from 1 April 2026 keeps the rates). Sources: Finance Act 2025, First Schedule; incometax.gov.in tax
// calculator. Rounding: tax to the rupee (s.288B rounds income to tens; s.288B/288A for tax), shown without paise.
import { d } from "./fin";
import type { Dec } from "./money";

export const FY = "FY2026-27";
type Slab = [upTo: number, rate: number];
const INF = Number.POSITIVE_INFINITY;

export const NEW: Slab[] = [
  [400000, 0],
  [800000, 5],
  [1200000, 10],
  [1600000, 15],
  [2000000, 20],
  [2400000, 25],
  [INF, 30],
];
export const OLD: Record<"below60" | "senior" | "super", Slab[]> = {
  below60: [
    [250000, 0],
    [500000, 5],
    [1000000, 20],
    [INF, 30],
  ],
  senior: [
    [300000, 0],
    [500000, 5],
    [1000000, 20],
    [INF, 30],
  ],
  super: [
    [500000, 0],
    [1000000, 20],
    [INF, 30],
  ],
};
export const STD = { new: 75000, old: 50000 };
/** s.87A: new regime rebate up to 60,000 when taxable income ≤ 12 lakh (with marginal relief); old up to 12,500 at ≤ 5 lakh. */
const REBATE = { new: [1200000, 60000], old: [500000, 12500] } as const;
/** Surcharge thresholds; the new regime stops at 25%. */
const SUR: [over: number, rate: number][] = [
  [5_00_00_000, 37],
  [2_00_00_000, 25],
  [1_00_00_000, 15],
  [50_00_000, 10],
];

export function slabTax(income: Dec, slabs: Slab[]): Dec {
  let tax = d(0);
  let low = 0;
  for (const [upTo, r] of slabs) {
    if (income.lte(low)) break;
    const top = upTo === INF ? income : D_min(income, d(upTo));
    tax = tax.plus(top.minus(low).mul(r).div(100));
    low = upTo;
  }
  return tax;
}
const D_min = (a: Dec, b: Dec) => (a.lt(b) ? a : b);

export type Regime = "new" | "old";
export function incomeTax(taxable: Dec, regime: Regime, age: keyof typeof OLD = "below60") {
  const slabs = regime === "new" ? NEW : OLD[age];
  const t = (x: Dec) => slabTax(x, slabs);
  let tax = t(taxable);
  const [limit, max] = REBATE[regime];
  let rebate = d(0);
  if (taxable.lte(limit)) rebate = D_min(tax, d(max));
  else if (regime === "new") {
    // Marginal relief: tax can't exceed the income above 12 lakh.
    const over = taxable.minus(limit);
    if (tax.gt(over)) rebate = tax.minus(over);
  }
  tax = tax.minus(rebate);
  // Surcharge with marginal relief: tax + surcharge ≤ tax at the threshold + income above it.
  let sur = d(0);
  for (const [over, rate] of SUR) {
    const r = regime === "new" && rate > 25 ? 25 : rate;
    if (taxable.gt(over)) {
      sur = tax.mul(r).div(100);
      const prev = SUR.find(([o]) => o < over);
      const atLine = t(d(over)).mul(1 + (prev ? (regime === "new" && prev[1] > 25 ? 25 : prev[1]) : 0) / 100);
      const capped = atLine.plus(taxable.minus(over)).minus(tax);
      if (sur.gt(capped)) sur = capped.lt(0) ? d(0) : capped;
      break;
    }
  }
  const cess = tax.plus(sur).mul(4).div(100);
  const total = tax.plus(sur).plus(cess).toDecimalPlaces(0);
  return { slab: t(taxable), rebate, sur, cess, total };
}
