// Money in phase 4 (PHASE-04 rules): decimal.js, never float, for anything shown as money.
// Rounding: half up to 2 decimals at display only; schedules carry full precision and close to exactly 0.
import Decimal from "decimal.js";
import { fmtFixed, fmtMoney, fmtNum } from "../../core/format";
import { ToolError } from "../../core/types";

export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof D>;

/** 2 decimals, half up, in the user's grouping: 12,34,567.89 or 1,234,567.89. */
export const money = (v: Decimal.Value) => fmtMoney(new D(v).toDecimalPlaces(2).toNumber());
/** Whole currency units (tax slabs, salaries shown without paise). */
export const money0 = (v: Decimal.Value) => fmtNum(new D(v).toDecimalPlaces(0).toNumber(), 0);
export const pct = (v: Decimal.Value, digits = 2) =>
  `${fmtFixed(new D(v).toDecimalPlaces(digits).toNumber(), digits)}%`;

/** A field check that names the field and its range: "Rate must be from 0 to 50%." */
export function need(ok: boolean, msg: string) {
  if (!ok) throw new ToolError(msg);
}
export const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
