import { describe, expect, it } from "vitest";
import { fitT } from "../src/ui/ZoomView";

describe("zoom view bounds", () => {
  it("keeps the scale between 1 and 5", () => {
    expect(fitT({ s: 0.2, x: 0, y: 0 }, 100, 100).s).toBe(1);
    expect(fitT({ s: 9, x: 0, y: 0 }, 100, 100).s).toBe(5);
  });
  it("at 1x the content cannot move", () => {
    expect(fitT({ s: 1, x: 40, y: -40 }, 100, 100)).toEqual({ s: 1, x: 0, y: 0 });
  });
  it("zoomed in, the content never leaves a gap at an edge", () => {
    expect(fitT({ s: 2, x: 30, y: -500 }, 100, 200)).toEqual({ s: 2, x: 0, y: -200 });
    expect(fitT({ s: 2, x: -50, y: -100 }, 100, 200)).toEqual({ s: 2, x: -50, y: -100 });
  });
});
