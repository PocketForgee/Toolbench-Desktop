import { describe, expect, it } from "vitest";
import { renamed } from "../src/tools/files/batch-rename";
import { groups } from "../src/tools/files/duplicate-file-finder";
import { BITS, lookalikes } from "../src/tools/images/similar-photo-finder";
import { sizeReport } from "../src/tools/files/file-size-analyzer";
import { overview } from "../src/tools/files/folder-overview";
import { outline } from "../src/tools/_lib/unpack";
import { detect, extFits } from "../src/tools/_lib/filetype";

const base = { pattern: "{name}", find: "", replace: "", case: "keep" as const, start: 1, pad: 2 };

describe("files tools", () => {
  it("renames with patterns, numbers, find/replace and case", () => {
    expect(renamed(["IMG_001.JPG", "IMG_002.JPG"], { ...base, pattern: "Trip {n}" })).toEqual([
      "Trip 01.jpg",
      "Trip 02.jpg",
    ]);
    expect(renamed(["My Résumé.PDF"], { ...base, case: "slug" })).toEqual(["my-resume.pdf"]);
    expect(renamed(["a b.txt"], { ...base, find: " ", replace: "_", case: "upper" })).toEqual(["A_B.txt"]);
    expect(renamed(["x.txt"], { ...base, pattern: "{date} {name}" }, new Date("2026-12-13T10:00:00Z"))).toEqual([
      "2026-12-13 x.txt",
    ]);
    expect(() => renamed(["a.txt", "b.txt"], { ...base, pattern: "same" })).toThrow("{name} or {n}");
  });
  it("groups duplicates by size and hash, biggest waste first", () => {
    const g = groups([
      { name: "a", size: 10, hash: "h1" },
      { name: "b", size: 10, hash: "h1" },
      { name: "c", size: 10, hash: "h2" },
      { name: "d", size: 99, hash: "h3" },
      { name: "e", size: 99, hash: "h3" },
    ]);
    expect(g.map((x) => x.map((f) => f.name))).toEqual([
      ["d", "e"],
      ["a", "b"],
    ]);
  });
  it("reports sizes and kinds", () => {
    const files = [
      { name: "big.mp4", size: 300 << 20, mime: "video/mp4" },
      { name: "a.jpg", size: 2 << 20, mime: "image/jpeg" },
      { name: "README", size: 500, mime: "" },
    ];
    const r = sizeReport(files);
    expect(r).toContain("3 files");
    expect(r.split("\n")[3]).toContain("big.mp4");
    expect(r).toContain("big.mp4 alone is over half the total.");
    const o = overview(files);
    expect(o).toMatch(/Videos\s+1/);
    expect(o).toContain(".(none)");
  });
  it("outlines an archive listing as folders", () => {
    const t = outline("x.zip", [
      { path: "docs/a.txt", size: 5, packed: 5, dir: false, encrypted: true },
      { path: "b.bin", size: 3, packed: 3, dir: false, encrypted: false },
    ]);
    expect(t.split("\n")).toEqual([
      "x.zip: 2 files, 8 B unpacked, locked with a password",
      "",
      "b.bin  3 B",
      "docs/",
      "  a.txt  5 B  (locked)",
    ]);
  });
  it("detects types and extension mismatches", () => {
    const pdf = new TextEncoder().encode("%PDF-1.7\n");
    expect(detect(pdf).ext).toBe("pdf");
    expect(extFits("x.pdf", detect(pdf))).toBe(true);
    expect(extFits("x.jpg", detect(pdf))).toBe(false);
    expect(detect(new TextEncoder().encode("a,b\n1,2\n3,4\n")).ext).toBe("csv");
  });
  it("groups lookalike photos, sharpest first, and keeps other shapes apart", () => {
    const p = (name: string, hash: string, sharp: number, w = 400, h = 300, size = 1000) => ({
      index: 0,
      name,
      size,
      hash,
      sharp,
      w,
      h,
    });
    const g = lookalikes(
      [
        p("blurry.jpg", "ffff0000ffff0000", 10),
        p("sharp.jpg", "ffff0000ffff0001", 90),
        p("crop.jpg", "ffff0000ffff0000", 50, 300, 300),
        p("other.jpg", "0000ffff0000ffff", 40),
      ],
      BITS.similar,
    );
    expect(g.map((x) => x.map((y) => y.name))).toEqual([["sharp.jpg", "blurry.jpg"]]);
    expect(lookalikes([p("a", "ffff0000ffff0000", 1), p("b", "ffff0000ff000000", 1)], BITS.close)).toEqual([]);
  });
});
