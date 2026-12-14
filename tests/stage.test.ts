import { describe, expect, it } from "vitest";
import { pixelBox } from "../src/tools/media/crop-video";
import { dragRect, fitRatio, MIN, ratioRect } from "../src/templates/stagebox";

const close = (a: object, b: object) =>
  Object.entries(b).forEach(([k, v]) => expect((a as Record<string, number>)[k]).toBeCloseTo(v as number, 6));

describe("preview window box", () => {
  it("places a ratio crop like the engine", () => {
    close(ratioRect(16 / 9, 1), { x: (1 - 9 / 16) / 2, y: 0, w: 9 / 16, h: 1 });
    close(ratioRect(16 / 9, 1, "left"), { x: 0, y: 0 });
    close(ratioRect(9 / 16, 1, "bottom"), { x: 0, y: 1 - 9 / 16, w: 1, h: 9 / 16 });
  });
  it("moves inside the picture", () => {
    const r = { x: 0.5, y: 0.5, w: 0.4, h: 0.4 };
    close(dragRect(r, "move", 0.5, -0.9, 1, null), { x: 0.6, y: 0, w: 0.4, h: 0.4 });
  });
  it("resizes from a corner, keeping the opposite corner", () => {
    const r = { x: 0.2, y: 0.2, w: 0.4, h: 0.4 };
    close(dragRect(r, "se", 0.1, 0.2, 1, null), { x: 0.2, y: 0.2, w: 0.5, h: 0.6 });
    close(dragRect(r, "nw", -0.5, -0.5, 1, null), { x: 0, y: 0, w: 0.6, h: 0.6 });
    expect(dragRect(r, "ne", -1, 1, 1, null).w).toBeCloseTo(MIN, 6);
  });
  it("holds a fixed shape while resizing", () => {
    // A 16:9 picture with a square crop: width / height in fractions is 9/16.
    const r = fitRatio({ x: 0, y: 0, w: 1, h: 1 }, 16 / 9, 1);
    const d = dragRect(r, "se", -0.1, 0, 16 / 9, 1);
    expect((d.w * 16) / (d.h * 9)).toBeCloseTo(1, 6);
    expect(d.x + d.w).toBeLessThanOrEqual(1 + 1e-9);
    expect(d.y + d.h).toBeLessThanOrEqual(1 + 1e-9);
  });
  it("turns a box into even pixels inside the video", () => {
    expect(pixelBox(320, 240, { x: 0.1, y: 0.1, w: 0.8, h: 0.8 })).toEqual({ x: 32, y: 24, w: 256, h: 192 });
    expect(pixelBox(321, 241, { x: 0.5, y: 0.5, w: 0.9, h: 0.9 })).toEqual({ x: 161, y: 121, w: 160, h: 120 });
  });
});
