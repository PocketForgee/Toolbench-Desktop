import { describe, expect, it } from "vitest";
import { fmtTime, parseTime, timeOr } from "../src/tools/_lib/media";
import trim from "../src/tools/media/trim-video";
import split from "../src/tools/media/split-video";

describe("timeline times", () => {
  it("formats seconds the way the time fields read them back", () => {
    expect(fmtTime(0)).toBe("0:00");
    expect(fmtTime(0.5)).toBe("0:00.5");
    expect(fmtTime(65.25)).toBe("1:05.25");
    expect(fmtTime(75)).toBe("1:15");
    expect(fmtTime(3725.125)).toBe("1:02:05.125");
    for (const t of [0, 0.5, 9.999, 65.25, 3725.125]) expect(parseTime(fmtTime(t))).toBeCloseTo(t, 3);
  });
  it("reads a half-typed time as the fallback", () => {
    expect(timeOr("1:", 7)).toBe(7);
    expect(timeOr("", null)).toBe(null);
  });
  it("trim keeps an end at the very end as 'to the end'", () => {
    const o = { start: "0:00", end: "", exact: false };
    expect(trim.timeline!.setRange!(o, 2, 10, 60)).toMatchObject({ start: "0:02", end: "0:10" });
    expect(trim.timeline!.setRange!(o, 2, 60, 60).end).toBe("");
    expect(trim.timeline!.range!({ ...o, start: "0:02", end: "" })).toEqual([2, null]);
  });
  it("split here turns on 'At times' with the cuts in order", () => {
    const o = { by: "every" as const, parts: 3, every: "0:30", at: "" };
    const n = split.timeline!.setCuts!(o, [12.5, 70]);
    expect(n).toMatchObject({ by: "at", at: "0:12.5, 1:10" });
    expect(split.timeline!.cuts!(n)).toEqual([12.5, 70]);
  });
});
