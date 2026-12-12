import { describe, expect, it } from "vitest";
import { at, clock, SPECS } from "../src/studios/timer/plans";

const plan = (id: string, o: Record<string, unknown> = {}) => SPECS[id]!.plan({ ...SPECS[id]!.defaults, ...o });

describe("phase timers", () => {
  it("box breathing: 3 s get ready, then 4 s phases, 4 rounds, then done", () => {
    const p = plan("breathing-exercise-box-4-7-8");
    expect(at(p, 1)).toMatchObject({ warm: true, left: 2 });
    expect(at(p, 3)).toMatchObject({ phase: { label: "Breathe in" }, round: 1, left: 4 });
    expect(at(p, 3 + 5)).toMatchObject({ phase: { kind: "hold" }, left: 3 });
    expect(at(p, 3 + 16)).toMatchObject({ round: 2, phase: { kind: "in" } });
    expect(at(p, 3 + 64)).toEqual({ done: true, total: 67 });
  });
  it("4-7-8 drops the empty hold: a round is 19 s", () => {
    const p = plan("breathing-exercise-box-4-7-8", { pattern: "478" });
    expect(p.phases.map((x) => x.secs)).toEqual([4, 7, 8]);
    expect(at(p, 3 + 19)).toMatchObject({ round: 2 });
  });
  it("pomodoro: the 4th break is long and the cycle repeats", () => {
    const p = plan("pomodoro-timer");
    expect(at(p, 25 * 60)).toMatchObject({ phase: { label: "Short break" } });
    expect(at(p, 4 * 25 * 60 + 3 * 5 * 60)).toMatchObject({ phase: { label: "Long break" } });
    expect(at(p, 4 * 25 * 60 + 3 * 5 * 60 + 15 * 60)).toMatchObject({ phase: { label: "Focus 1 of 4" }, round: 2 });
  });
  it("16:8 fasting: 16 h fast then an 8 h window, every day", () => {
    const p = plan("intermittent-fasting-timer");
    expect(at(p, 15.5 * 3600)).toMatchObject({ phase: { kind: "fast" }, left: 1800 });
    expect(at(p, 17 * 3600)).toMatchObject({ phase: { kind: "eat" }, left: 7 * 3600 });
    expect(at(p, 24 * 3600 + 1)).toMatchObject({ round: 2, phase: { kind: "fast" } });
  });
  it("Tabata is 10 s + 8 × 30 s; EMOM has no rest phase", () => {
    expect(at(plan("interval-timer-hiit-tabata"), 250)).toEqual({ done: true, total: 250 });
    expect(plan("interval-timer-hiit-tabata", { preset: "emom" }).phases).toHaveLength(1);
  });
  it("countdown never plans 0 s, and clocks read right", () => {
    expect(plan("countdown-timer", { m: 0 }).phases[0]!.secs).toBe(1);
    expect([clock(65), clock(3600), clock(0.2), clock(-3)]).toEqual(["1:05", "1:00:00", "0:01", "0:00"]);
  });
  it("random settings never break the plan", () => {
    for (const id of Object.keys(SPECS))
      for (const v of [NaN, -1, 1e9, "x", undefined]) {
        const p = SPECS[id]!.plan(Object.fromEntries(SPECS[id]!.fields.map((f) => [f.key, v])));
        expect(p.phases.every((x) => x.secs > 0 && Number.isFinite(x.secs))).toBe(true);
      }
  });
});
