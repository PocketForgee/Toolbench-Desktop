import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { catalog, groups, ORDER } from "../src/core/catalog";
import { search } from "../src/core/search";

const top = (q: string) => search(catalog.tools, q, 5).map((t) => t.id);

describe("catalog", () => {
  it("has 1,010 unique ids and group counts that add up", () => {
    expect(new Set(catalog.tools.map((t) => t.id)).size).toBe(1010);
    expect(ORDER.reduce((n, g) => n + groups[g].length, 0)).toBe(catalog.total);
    for (const g of ORDER) expect(groups[g].length).toBe(catalog.counts[g]);
  });
});

describe("search", () => {
  it('"compress" ranks Image Compressor first', () => expect(top("compress")[0]).toBe("image-compressor"));
  it("synonyms: shrink photo", () => expect(top("shrink photo")[0]).toBe("image-compressor"));
  it("loan finds the EMI calculator", () => expect(top("loan")).toContain("emi-calculator"));
  it("multi-word: merge pdf", () => expect(top("merge pdf")[0]).toBe("merge-pdf"));
  it("subsequence: imgcmp", () => expect(top("imgcmp")).toContain("image-compressor"));
  it("no match returns nothing", () => expect(top("zzzzqqq")).toEqual([]));
  it("empty query returns the first tools", () => expect(search(catalog.tools, "  ", 3)).toHaveLength(3));
  it("never throws on any input", () =>
    fc.assert(
      fc.property(fc.string(), (q) => Array.isArray(search(catalog.tools, q, 10))),
      { numRuns: 200 },
    ));
});
