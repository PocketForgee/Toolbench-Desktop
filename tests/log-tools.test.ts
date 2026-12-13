// @vitest-environment happy-dom
// The sums, flags and predictions behind the log studios, and the shared form reading and CSV export.
import { describe, expect, it } from "vitest";
import type { LogRecord } from "../src/core/types";
import { readForm, toCsv } from "../src/studios/kit/log";
import bp, { bpFlag } from "../src/tools/health/blood-pressure-log";
import sugar, { sugarFlag } from "../src/tools/health/blood-sugar-log";
import { cycles } from "../src/tools/health/period-tracker-local";
import { times, today } from "../src/tools/health/medicine-schedule-planner";
import weight from "../src/tools/health/weight-log-with-chart";
import budget from "../src/tools/finance/monthly-budget-tracker";
import { nextRenewal, yearly } from "../src/tools/finance/subscription-cost-tracker";
import { balance } from "../src/tools/business/cash-book-ledger";
import { stock } from "../src/tools/business/stock-and-inventory-tracker";
import { latest } from "../src/tools/productivity/goal-and-okr-tracker";
import { plan } from "../src/tools/social/content-calendar-planner";
import travel from "../src/tools/travel/travel-budget-planner";

const DAY = 86400000;
const NOW = new Date(2026, 11, 14, 12).getTime();
let id = 0;
const rec = (at: number, data: LogRecord["data"]): LogRecord => ({ id: ++id, at, data });
const sum = (def: { log?: { summary?(r: LogRecord[], now: number): [string, string][] } }, rs: LogRecord[]) =>
  Object.fromEntries(def.log!.summary!(rs, NOW));

describe("form and CSV", () => {
  const fields = bp.log!.fields;
  it("reads numbers (with a decimal comma), refuses out-of-range and missing values", () => {
    expect(readForm(fields, { sys: "121", dia: "79,5", pulse: "", arm: "left", note: " ok " })).toEqual({
      sys: 121,
      dia: 79.5,
      arm: "left",
      note: "ok",
    });
    expect(readForm(fields, { sys: "300", dia: "80" })).toMatch(/can't be above 260/);
    expect(readForm(fields, { sys: "", dia: "80" })).toMatch(/Fill in systolic/);
    expect(readForm(fields, { sys: "12x", dia: "80" })).toMatch(/must be a number/);
    expect(readForm(fields, { sys: "120", dia: "80", arm: "both" })).toMatch(/Pick arm/);
  });
  it("exports oldest first, with labels for choices and quotes where needed", () => {
    const csv = toCsv(fields, [
      rec(new Date(2026, 0, 2, 9, 5).getTime(), { sys: 130, dia: 85, arm: "right", note: 'said "hi", left' }),
      rec(new Date(2026, 0, 1, 8, 0).getTime(), { sys: 120, dia: 80 }),
    ]);
    expect(csv.split("\r\n")).toEqual([
      "Date,Time,Systolic (top) (mmHg),Diastolic (bottom) (mmHg),Pulse (bpm),Arm,Note",
      "2026-01-01,08:00,120,80,,,",
      '2026-01-02,09:05,130,85,,Right,"said ""hi"", left"',
      "",
    ]);
  });
});

describe("health logs", () => {
  it("flags blood pressure by the AHA categories", () => {
    const f = (sys: number, dia: number) => bpFlag(rec(0, { sys, dia }));
    expect([f(115, 75), f(125, 75), f(132, 70), f(118, 92), f(185, 100), f(85, 55)]).toEqual([
      null,
      "Elevated",
      "High (stage 1)",
      "High (stage 2)",
      "Very high: get medical help if you feel unwell",
      "Low",
    ]);
    expect(
      sum(bp, [
        rec(NOW - DAY, { sys: 120, dia: 80 }),
        rec(NOW - 2 * DAY, { sys: 130, dia: 90 }),
        rec(NOW - 20 * DAY, { sys: 150, dia: 100 }),
      ]),
    ).toEqual({
      "Average, 7 days": "125/85 (2)",
      "Average, 30 days": "133/90 (3)",
    });
  });
  it("turns mmol/L into mg/dL and flags lows and fasting highs", () => {
    const d = sugar.log!.derive!({ value: 7, unit: "mmol", when: "fasting" });
    expect(d.mgdl).toBe(126.1);
    expect(sugarFlag(rec(0, d))).toBe("High for fasting");
    expect(sugarFlag(rec(0, sugar.log!.derive!({ value: 65, unit: "mgdl" })))).toBe("Low");
    expect(sugarFlag(rec(0, sugar.log!.derive!({ value: 150, unit: "mgdl", when: "after" })))).toBeNull();
  });
  it("weight: latest, 30-day change, lowest and highest", () => {
    expect(
      sum(weight, [rec(NOW - 40 * DAY, { kg: 80 }), rec(NOW - 31 * DAY, { kg: 78 }), rec(NOW - DAY, { kg: 75.5 })]),
    ).toMatchObject({
      Latest: "75.5 kg",
      "Change in 30 days": `${"−"}2.5 kg`,
      Lowest: "75.5 kg",
      Highest: "80 kg",
    });
  });
  it("period cycles skip missed months and slips", () => {
    const s = [0, 28, 57, 140, 168, 170].map((d) => rec(NOW - 200 * DAY + d * DAY, {}));
    expect(cycles(s)).toEqual([28, 29, 28]);
  });
  it("reads dose times and lists today's doses within the course", () => {
    expect(times("8:00, 14:30 9 pm")).toEqual([480, 870, 1260]);
    expect(times("12am, 12pm")).toEqual([0, 720]);
    expect(times("25:00")).toBeNull();
    expect(times("")).toBeNull();
    const rs = [
      rec(NOW - 2 * DAY, { name: "A", dose: "1 tab", times: "21:00, 8:00", days: 5 }),
      rec(NOW - 10 * DAY, { name: "B", times: "13:00", days: 3 }),
      rec(NOW + DAY, { name: "C", times: "9:00" }),
    ];
    expect(today(rs, NOW)).toEqual([
      ["08:00", "A 1 tab"],
      ["21:00", "A 1 tab"],
    ]);
  });
});

describe("money and stock logs", () => {
  it("budget: this month's income, spending and top category", () => {
    const rs = [
      rec(NOW - DAY, { type: "in", amount: 1000, cat: "salary" }),
      rec(NOW - 2 * DAY, { type: "out", amount: 300, cat: "food" }),
      rec(NOW - 3 * DAY, { type: "out", amount: 100, cat: "rent" }),
      rec(NOW - 40 * DAY, { type: "out", amount: 999, cat: "rent" }),
    ];
    const s = sum(budget, rs);
    expect(s["Spent this month"]).toBe("400.00");
    expect(s["Left"]).toBe("+600.00");
    expect(s["Food and groceries"]).toBe("300.00 (75%)");
  });
  it("subscriptions: yearly cost and the next renewal", () => {
    const r = rec(new Date(2026, 0, 31).getTime(), { price: 10, cycle: "month" });
    expect(yearly(r)).toBe(120);
    expect(yearly(rec(0, { price: 1, cycle: "week" }))).toBe(52);
    expect(nextRenewal(r, NOW)).toBeGreaterThanOrEqual(NOW);
    expect(nextRenewal(r, NOW) - NOW).toBeLessThan(32 * DAY);
  });
  it("cash book balance and stock on hand", () => {
    expect(balance([rec(1, { type: "in", amount: 50 }), rec(2, { type: "out", amount: 20 })])).toBe(30);
    const st = stock([
      rec(1, { item: "Rice", move: "in", qty: 10, price: 50 }),
      rec(2, { item: "rice ", move: "out", qty: 3 }),
      rec(3, { item: "Oil", move: "in", qty: 5 }),
      rec(4, { item: "Oil", move: "count", qty: 4, price: 120 }),
    ]);
    expect(st).toEqual([
      { name: "Rice", qty: 7, price: 50 },
      { name: "Oil", qty: 4, price: 120 },
    ]);
  });
  it("travel: the latest trip's total and daily average", () => {
    const s = sum(travel, [
      rec(NOW - 2 * DAY, { trip: "Goa", amount: 100, cat: "food" }),
      rec(NOW - DAY, { trip: "Goa", amount: 300, cat: "stay" }),
      rec(NOW - 90 * DAY, { trip: "Pune", amount: 50 }),
    ]);
    expect(s["Goa: total"]).toBe("400.00");
    expect(s["A day"]).toBe("200.00 (2 days)");
    expect(s["Pune: total"]).toBe("50.00");
  });
});

describe("planning logs", () => {
  it("goals: the latest check-in per goal", () => {
    const l = latest([
      rec(1, { goal: "Run", pct: 10 }),
      rec(2, { goal: "Read", pct: 50 }),
      rec(3, { goal: "run", pct: 40 }),
    ]);
    expect(l.map((r) => r.data.pct)).toEqual([40, 50]);
  });
  it("content: due this week, overdue and posted", () => {
    expect(
      plan(
        [
          rec(NOW + DAY, { status: "draft" }),
          rec(NOW - DAY, { status: "idea" }),
          rec(NOW - DAY, { status: "posted" }),
          rec(NOW + 9 * DAY, { status: "ready" }),
        ],
        NOW,
      ),
    ).toEqual({ week: 1, late: 1, posted: 1 });
  });
});
