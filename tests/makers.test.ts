// The makers' layout engine and the helpers with rules in them (FDA rounding, calendar weeks, paths, timetables).
import { describe, expect, it } from "vitest";
import { designPdf, lines, type Design } from "../src/tools/_lib/design";
import { usRound } from "../src/tools/kitchen/nutrition-label-maker";
import { events, weeks } from "../src/tools/productivity/printable-calendar-maker";
import { bounds, parsePath, transform, writePath } from "../src/tools/design/svg-path-editor";
import { plan } from "../src/tools/student/study-timetable-maker";
import { parseQuiz, shuffled } from "../src/tools/student/quiz-maker-mcq";

const card: Design = {
  w: 85,
  h: 55,
  bg: "#2b4c7e",
  els: [
    { t: "rect", x: 0, y: 0, w: 85, h: 10, fill: "#ffffff" },
    { t: "text", x: 6, y: 20, w: 73, text: "Asha", size: 12, align: "center" },
  ],
};

describe("design", () => {
  it("wraps, cuts long words and ends a clipped paragraph with …", () => {
    expect(lines("a b", 10, false, 100)).toEqual(["a b"]);
    expect(lines("x".repeat(80), 10, false, 30).every((l) => l.length > 0 && l.length < 80)).toBe(true);
    const ls = lines("one two three four five six seven", 10, false, 12, 2);
    expect(ls).toHaveLength(2);
    expect(ls[1]!.endsWith("…")).toBe(true);
    expect(lines("a\u0001b\tc", 10, false, 100)).toEqual(["ab c"]); // runs of spaces collapse when wrapping
  });
  it("adds bleed and marks around the trim, and grows edge boxes into the bleed", () => {
    const d = designPdf([card], "c", { bleed: 3, marks: true });
    expect(d.page).toBe("107x77");
    const bg = d.blocks[0] as { xMm: number; wMm: number };
    expect([bg.xMm, bg.wMm]).toEqual([8, 91]);
    const band = d.blocks[1] as { xMm: number; yMm: number; wMm: number; hMm: number };
    expect([band.xMm, band.yMm, band.wMm, band.hMm]).toEqual([8, 8, 91, 13]);
    expect(d.blocks.filter((b) => b.type === "shape" && b.kind === "line")).toHaveLength(8);
  });
  it("tiles cards on A4 with cut guides", () => {
    const d = designPdf([card], "c", { sheet: true });
    expect(d.page).toBe("a4");
    const texts = d.blocks.filter((b) => b.type === "at");
    expect(texts).toHaveLength(10); // 2 across × 5 down
    expect(() => designPdf([{ ...card, w: 300 }], "x", { sheet: true })).toThrow(/too big/);
  });
});

describe("nutrition rounding (FDA)", () => {
  it("rounds like the label rules", () => {
    expect([usRound("kcal", 4), usRound("kcal", 47), usRound("kcal", 152)]).toEqual(["0", "45", "150"]);
    expect([usRound("fat", 0.4), usRound("fat", 2.3), usRound("fat", 8.4)]).toEqual(["0g", "2.5g", "8g"]);
    expect([usRound("chol", 1), usRound("chol", 4), usRound("chol", 12)]).toEqual(["0mg", "Less than 5mg", "10mg"]);
    expect([usRound("mg", 38), usRound("mg", 146)]).toEqual(["40mg", "150mg"]);
    expect([usRound("g", 0.3), usRound("g", 0.7), usRound("g", 4.6)]).toEqual(["0g", "Less than 1g", "5g"]);
  });
});

describe("calendar", () => {
  it("lays out weeks from Monday or Sunday", () => {
    const mon = weeks(2027, 1, true); // February 2027 starts on a Monday
    expect(mon).toHaveLength(4);
    expect(mon[0]![0]).toBe(1);
    const sun = weeks(2027, 1, false);
    expect(sun[0]!.slice(0, 2)).toEqual([0, 1]);
    expect(events("2027-01-26 Republic Day\n2027-01-26 Parade").get("2027-01-26")).toEqual(["Republic Day", "Parade"]);
    expect(() => events("2027-13-01 x")).toThrow();
  });
});

describe("svg paths", () => {
  it("round-trips relative and absolute, keeps arcs right when mirrored", () => {
    const segs = parsePath("M10 20 c5 0 10 5 10 10 s-5 10 -10 10 z m30 0 h5");
    const rel = writePath(segs, true, 2);
    expect(writePath(parsePath(rel), false, 2)).toBe(writePath(segs, false, 2));
    expect(writePath(segs, false, 2)).toBe("M10 20 C15 20 20 25 20 30 S15 40 10 40 Z M40 20 H45");
    expect(writePath(transform(parsePath("M0 0 A5 5 0 0 1 10 0"), -2, 1, 0, 0), false, 2)).toBe(
      "M0 0 A10 5 0 0 0 -20 0",
    );
    expect(bounds(parsePath("M0 0 L10 0 V5"))).toEqual({ x: 0, y: 0, w: 10, h: 5 });
    expect(() => parsePath("M0 0 L1")).toThrow(/number/);
  });
});

describe("timetable and quiz", () => {
  it("spreads sessions and avoids repeats in a day", () => {
    const g = plan(
      [
        { name: "A", n: 3 },
        { name: "B", n: 3 },
      ],
      3,
      2,
    );
    for (const day of g) expect(new Set(day).size).toBe(2);
  });
  it("parses marks three ways and shuffles with the answer", () => {
    const qs = parseQuiz("1. One?\n*a) yes\nb) no\n\nQ2: Two?\na) x\nb) y *\n\nThree?\na) p\nb) q\nAnswer: a");
    expect(qs.map((q) => q.answer)).toEqual([0, 1, 0]);
    expect(qs[0]!.q).toBe("One?");
    const s = shuffled(qs, 3);
    s.forEach((q, i) => expect(q.options[q.answer]).toBe(qs[i]!.options[qs[i]!.answer]));
  });
});
