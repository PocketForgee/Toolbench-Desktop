import { describe, expect, it } from "vitest";
import { fresh, merge, nextLabel, parseCards, review, typingStats } from "../src/studios/learn/model";

const DAY = 86_400_000;

describe("SM-2 review", () => {
  it("grows 1 day, 6 days, then by ease", () => {
    let c = fresh("hola", "hello", 0);
    c = review(c, 4, 0);
    expect([c.interval, c.reps, c.due]).toEqual([1, 1, DAY]);
    c = review(c, 4, DAY);
    expect(c.interval).toBe(6);
    c = review(c, 4, 7 * DAY);
    expect(c.interval).toBe(15); // 6 × 2.5
    expect(c.ease).toBeCloseTo(2.5);
  });
  it("a miss restarts in 10 minutes and lowers ease, never below 1.3", () => {
    let c = review(review(fresh("a", "b", 0), 4, 0), 0, 0);
    expect([c.reps, c.interval, c.due]).toEqual([0, 0, 600_000]);
    expect(c.ease).toBeCloseTo(1.7);
    for (let i = 0; i < 10; i++) c = review(c, 0, 0);
    expect(c.ease).toBe(1.3);
  });
  it("labels the next gap", () => {
    const c = fresh("a", "b", 0);
    expect(nextLabel(c, 0, 0)).toBe("10 min");
    expect(nextLabel(c, 4, 0)).toBe("1 day");
  });
});

describe("deck text", () => {
  it("splits on tab, bar, semicolon or dash and drops half cards", () => {
    expect(parseCards("dog\tperro\ncat | gato\nsun ; sol\nmoon - luna\nlonely\n")).toEqual([
      ["dog", "perro"],
      ["cat", "gato"],
      ["sun", "sol"],
      ["moon", "luna"],
    ]);
  });
  it("keeps history for unchanged fronts", () => {
    const old = [{ ...fresh("dog", "perro", 0), reps: 3, interval: 15 }];
    const m = merge(old, "dog | el perro\nnew | nuevo", 5);
    expect(m[0]).toMatchObject({ back: "el perro", reps: 3, interval: 15 });
    expect(m[1]).toMatchObject({ front: "new", reps: 0, due: 5 });
  });
});

describe("typing stats", () => {
  it("counts 5 characters a word", () => {
    // 50 characters in 30 s = 10 words in half a minute = 20 WPM; 2 mistakes take 4 off
    const target = "the quick brown fox jumps over the lazy dog again!";
    const typed = "the quick brown fox jumps over the lazy dog agaon?";
    expect(typingStats(target, typed, 30_000)).toEqual({ gross: 20, net: 16, accuracy: 96, errors: 2 });
  });
  it("is safe before typing starts", () => {
    expect(typingStats("abc", "", 0)).toEqual({ gross: 0, net: 0, accuracy: 100, errors: 0 });
  });
});

describe("times tables quiz", () => {
  it("draws only from the chosen tables and never repeats a fact back to back", async () => {
    const { makeQuiz } = await import("../src/studios/learn/model");
    const q = makeQuiz([7], 12, 200);
    expect(q).toHaveLength(200);
    const fact = (x: { a: number; b: number }) => (x.a === 7 ? x.b : x.a);
    for (const [i, x] of q.entries()) {
      expect(x.a === 7 || x.b === 7).toBe(true);
      expect(fact(x)).toBeGreaterThanOrEqual(1);
      expect(fact(x)).toBeLessThanOrEqual(12);
      if (i) expect(fact(x)).not.toBe(fact(q[i - 1]!));
    }
  });
});
