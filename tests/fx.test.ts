import { describe, expect, it } from "vitest";
import { ageDays, convert, parseRates, SEED } from "../src/studios/money/fx";

describe("currency rates", () => {
  it("converts through EUR", () => {
    expect(convert(1.082, "USD", "EUR", SEED)).toBeCloseTo(1, 6);
    expect(convert(100, "USD", "INR", SEED)).toBeCloseTo((100 / 1.082) * 100.004, 6);
    expect(() => convert(1, "USD", "XXX", SEED)).toThrow("No rate for XXX");
  });
  it("keeps only valid rates from the service", () => {
    const r = parseRates({
      date: "2026-12-12",
      rates: { USD: 1.1, GBP: 0.8, JPY: 170, INR: 99, AUD: 1.6, bad: 2, NOK: -1 },
    });
    expect(Object.keys(r.rates).sort()).toEqual(["AUD", "EUR", "GBP", "INR", "JPY", "USD"]);
    expect(() => parseRates({ rates: {} })).toThrow();
    expect(() => parseRates("<html>")).toThrow();
  });
  it("counts the rates' age in days", () => {
    expect(ageDays("2026-12-11", Date.parse("2026-12-14T12:00:00Z"))).toBe(2);
    expect(ageDays("2026-12-14", Date.parse("2026-12-14T12:00:00Z"))).toBe(0);
  });
});
