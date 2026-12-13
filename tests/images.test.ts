// The TypeScript side of the image tools: how engine output is worded, and the built-in LUTs.
import { colour, editOps, START } from "../src/tools/_lib/photoedit";
import { svgSize } from "../src/tools/images/svg-to-png";
import { exifDate } from "../src/tools/images/batch-exif-date-editor";
import { describe, expect, it } from "vitest";
import { perFile } from "../src/tools/_lib/imagetool";
import { describeColors } from "../src/tools/images/color-extractor";
import { cubeText, LOOKS } from "../src/tools/images/lut-color-grade-cube";
import { paletteCode } from "../src/tools/images/palette-from-image";
import { ratioText } from "../src/tools/_lib/imgsize";

const one = "## a.jpg\nd62828 0.7500\n1d4ed8 0.2500";

describe("image tool text", () => {
  it("splits per-file engine text", () => {
    expect(perFile(one)).toEqual([["a.jpg", ["d62828 0.7500", "1d4ed8 0.2500"]]]);
    expect(perFile("## a\nx\n\n## b\ny")).toEqual([
      ["a", ["x"]],
      ["b", ["y"]],
    ]);
  });
  it("describes colours without the file name for one file", () => {
    const t = describeColors(one);
    expect(t.split("\n")[0]).toMatch(/^#D62828\s+75\.0%\s+rgb\(214, 40, 40\)\s+hsl\(0 69% 50%\)/);
    expect(t).not.toContain("a.jpg");
  });
  it("writes palettes as code", () => {
    expect(paletteCode(one, "css")).toBe(":root {\n  --palette-1: #d62828;\n  --palette-2: #1d4ed8;\n}");
    expect(JSON.parse(paletteCode(one, "json"))).toEqual(["#d62828", "#1d4ed8"]);
  });
  it("builds a valid identity-sized cube for every look", () => {
    for (const [, f] of Object.values(LOOKS)) {
      const lines = cubeText(f, 5).split("\n");
      expect(lines[0]).toBe("LUT_3D_SIZE 5");
      expect(lines).toHaveLength(1 + 125);
      for (const l of lines.slice(1)) for (const v of l.split(" ").map(Number)) expect(v >= 0 && v <= 1).toBe(true);
    }
    expect(cubeText((c) => c, 2).split("\n")[2]).toBe("1.0000 0.0000 0.0000");
  });
  it("names aspect ratios", () => {
    expect(ratioText(1920, 1080)).toBe("16:9");
    expect(ratioText(1000, 1000)).toBe("1:1");
    expect(ratioText(4033, 3024)).toMatch(/^≈ 4:3/);
  });
  it("reads an SVG's size from width/height or its viewBox", () => {
    expect(svgSize('<svg width="64" height="32">')).toEqual([64, 32]);
    expect(svgSize('<svg viewBox="0 0 24 12">')).toEqual([24, 12]);
    expect(svgSize('<svg width="48px" viewBox="0 0 24 12">')).toEqual([48, 24]);
    expect(svgSize("<svg>")).toEqual([300, 150]);
  });
  it("writes EXIF dates", () => {
    expect(exifDate("2026-12-13 10:30")).toBe("2026:12:13 10:30:00");
    expect(exifDate("2026:1:2")).toBe("2026:01:02 00:00:00");
    expect(() => exifDate("13/12/2026")).toThrow(/like 2026-12-13/);
  });
  it("turns photo edits into engine steps, and previews colour as the engine does", () => {
    expect(editOps(START)).toEqual([]);
    expect(editOps({ ...START, rotate: 90, shape: "1:1", brightness: 10, look: "gray" }).map((o) => o.op)).toEqual([
      "rotate",
      "ratio",
      "adjust",
      "gray",
    ]);
    const px = new Uint8ClampedArray([10, 128, 250, 255]);
    colour(px, START);
    expect([...px]).toEqual([10, 128, 250, 255]);
    colour(px, { ...START, look: "gray" });
    expect(px[0]).toBe(px[1]);
    expect(px[1]).toBe(px[2]);
  });
});
