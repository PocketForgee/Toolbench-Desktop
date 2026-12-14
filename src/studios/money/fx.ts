// Exchange rates: the European Central Bank's daily reference rates, fetched through Frankfurter
// (api.frankfurter.dev), which serves the same ECB numbers with CORS so the app can read them.
// Every rate is "1 EUR = x"; a cross rate is x(to) / x(from).
import { ToolError } from "../../core/types";
import { net } from "../../tools/_lib/online";

export type Rates = { date: string; rates: Record<string, number> };

/** Shipped with the app, so it converts on first launch with no internet. */
export const SEED: Rates = {
  date: "2026-12-11",
  rates: {
    EUR: 1,
    AUD: 1.6561,
    BRL: 6.2078,
    CAD: 1.5524,
    CHF: 0.9297,
    CNY: 7.2284,
    CZK: 24.495,
    DKK: 7.4751,
    GBP: 0.83505,
    HKD: 8.4751,
    HUF: 368.43,
    IDR: 19898.95,
    ILS: 3.5935,
    INR: 100.004,
    ISK: 136.8,
    JPY: 174.42,
    KRW: 1434.19,
    MXN: 21.5423,
    MYR: 4.5152,
    NOK: 10.726,
    NZD: 2.0065,
    PHP: 69.292,
    PLN: 4.4675,
    RON: 5.3491,
    SEK: 11.2785,
    SGD: 1.4024,
    THB: 36.745,
    TRY: 55.4064,
    USD: 1.082,
    ZAR: 18.9058,
  },
};

export const URL = "https://api.frankfurter.dev/v1/latest";

/** The service's answer, checked: a date and only positive, finite rates for 3-letter codes. */
export function parseRates(j: unknown): Rates {
  const o = j as { date?: unknown; rates?: unknown };
  if (typeof o?.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.date) || typeof o.rates !== "object" || !o.rates)
    throw new ToolError("The rates service sent something unexpected. Try again later.");
  const rates: Record<string, number> = { EUR: 1 };
  for (const [k, v] of Object.entries(o.rates as Record<string, unknown>))
    if (/^[A-Z]{3}$/.test(k) && typeof v === "number" && Number.isFinite(v) && v > 0) rates[k] = v;
  if (Object.keys(rates).length < 5) throw new ToolError("The rates service sent too few rates. Try again later.");
  return { date: o.date, rates };
}

export async function fetchRates(signal?: AbortSignal): Promise<Rates> {
  const r = await net(URL, { what: "the exchange-rate service", signal });
  return parseRates(await r.json());
}

export function convert(amount: number, from: string, to: string, r: Rates): number {
  const a = r.rates[from];
  const b = r.rates[to];
  if (!a || !b) throw new ToolError(`No rate for ${a ? to : from}.`);
  return (amount / a) * b;
}

/** Whole days from the rates' date to today (ECB publishes on working days only). */
export const ageDays = (date: string, now = Date.now()) =>
  Math.max(0, Math.floor((now - Date.parse(date + "T16:00:00Z")) / 86_400_000));
