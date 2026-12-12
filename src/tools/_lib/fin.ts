// Finance maths in decimal.js (PHASE-04: never float for money). Rates are percentages a year unless named.
import { ToolError } from "../../core/types";
import { D, type Dec } from "./money";

export const d = (v: number | string | Dec) => new D(v as never);

/** Money field check: a finite amount within [min, max]. */
export function amount(v: unknown, what: string, min = 0, max = 1e13): Dec {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
    throw new ToolError(`${what} must be from ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}.`);
  return d(v);
}
export function rate(v: unknown, what = "Rate", min = 0, max = 50): Dec {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
    throw new ToolError(`${what} must be from ${min} to ${max}%.`);
  return d(v);
}
export function count(v: unknown, what: string, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max)
    throw new ToolError(`${what} must be a whole number from ${min} to ${max}.`);
  return v;
}
export function years(v: unknown, what = "Years", max = 60): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0 || v > max)
    throw new ToolError(`${what} must be above 0 and at most ${max}.`);
  return v;
}

/** Monthly instalment on a reducing balance: P·r(1+r)^n / ((1+r)^n − 1); r = 0 splits evenly. */
export function pmt(P: Dec, rMonth: Dec, n: number): Dec {
  if (rMonth.isZero()) return P.div(n);
  const f = rMonth.plus(1).pow(n);
  return P.mul(rMonth).mul(f).div(f.minus(1));
}

export type AmRow = { m: number; pay: Dec; interest: Dec; principal: Dec; extra: Dec; balance: Dec };
/**
 * Month-by-month schedule at full precision; the last payment closes the balance to exactly 0.
 * `extra(m)` is a prepayment in month m. With `keepEmi` the instalment stays and the tenure shortens.
 */
export function amortize(P: Dec, annual: Dec, n: number, extra: (m: number) => Dec = () => d(0)): AmRow[] {
  const r = annual.div(1200);
  const e = pmt(P, r, n);
  const rows: AmRow[] = [];
  let bal = P;
  for (let m = 1; m <= n * 2 && bal.gt(0); m++) {
    const interest = bal.mul(r);
    let principal = e.minus(interest);
    if (principal.gte(bal) || m >= n) principal = bal;
    bal = bal.minus(principal);
    let x = D.min(extra(m), bal);
    if (x.lt(0)) x = d(0);
    bal = bal.minus(x);
    rows.push({ m, pay: principal.plus(interest), interest, principal, extra: x, balance: bal });
  }
  return rows;
}
export const sum = (xs: Dec[]) => xs.reduce((a, b) => a.plus(b), d(0));

/** Future value of P after t years at r% compounded k times a year. */
export const fvLump = (P: Dec, r: Dec, t: number, k: number) =>
  P.mul(
    r
      .div(100 * k)
      .plus(1)
      .pow(d(t).mul(k)),
  );

/** Future value of `pay` every period for n periods at rate i a period; `due` = paid at the start (SIP convention). */
export function fvSeries(pay: Dec, i: Dec, n: number, due: boolean): Dec {
  if (i.isZero()) return pay.mul(n);
  const v = pay.mul(i.plus(1).pow(n).minus(1)).div(i);
  return due ? v.mul(i.plus(1)) : v;
}

/** Root of f in [lo, hi] by bisection (always converges; 200 halvings is far below a paise). */
export function solve(f: (x: number) => number, lo: number, hi: number): number | null {
  let flo = f(lo);
  const fhi = f(hi);
  if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) return null;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (fm === 0) return mid;
    if (fm * flo < 0) hi = mid;
    else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

/** IRR of periodic cash flows (first one at t = 0), as a rate a period. */
export function irr(flows: number[]): number | null {
  const npv = (r: number) => flows.reduce((s, c, t) => s + c / (1 + r) ** t, 0);
  return solve(npv, -0.9999, 100);
}
/** XIRR (Excel convention): Σ c / (1+r)^(days/365) = 0. */
export function xirr(flows: { t: number; c: number }[]): number | null {
  const t0 = Math.min(...flows.map((f) => f.t));
  const f = (r: number) => flows.reduce((s, x) => s + x.c / (1 + r) ** ((x.t - t0) / 86_400_000 / 365), 0);
  return solve(f, -0.9999, 1000);
}

/** Year-by-year rows from a monthly schedule (paid, interest, principal incl. prepayments, closing balance). */
export function yearly(rows: AmRow[], fmt: (v: Dec) => string): string[][] {
  const out: string[][] = [];
  for (let y = 0; y * 12 < rows.length; y++) {
    const part = rows.slice(y * 12, y * 12 + 12);
    out.push([
      String(y + 1),
      fmt(sum(part.map((r) => r.principal.plus(r.extra)))),
      fmt(sum(part.map((r) => r.interest))),
      fmt(part[part.length - 1]!.balance),
    ]);
  }
  return out;
}
export const YEAR_HEAD = ["Year", "Principal", "Interest", "Balance"];
/** Never below zero (a payment limit, a taxable amount). */
export const D0 = (v: Dec) => (v.lt(0) ? d(0) : v);
