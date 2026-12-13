import { describe, expect, it } from "vitest";
import { joinPdf, sheetPdf, specPdf } from "../src/tools/_lib/docpdf";
import { SHEETS } from "../src/tools/business/label-sheet-maker";
import { months } from "../src/tools/business/rent-receipt-generator-hra";
import { blend } from "../src/tools/business/business-name-generator";

describe("document PDFs", () => {
  it("lays a spec out as header, table and totals", () => {
    const d = specPdf(
      {
        title: "Invoice",
        sub: ["No. 1"],
        from: ["Acme"],
        blocks: [],
        head: ["A", "B"],
        widths: [0.5, 0.5],
        right: [false, true],
        rows: [["x", "1"]],
        totals: [["Total", "1"]],
      },
      "inv",
    );
    expect(d.blocks.map((b) => b.type)).toEqual(["row", "rule", "table", "row"]);
  });
  it("fills sheets in pages of the sheet's size", () => {
    const s = SHEETS["a4-21"]![1];
    const d = sheetPdf(
      Array.from({ length: 25 }, () => [{ type: "text" as const, text: "x" }]),
      s,
      "l",
    );
    expect(d.blocks.filter((b) => b.type === "break")).toHaveLength(1);
    expect(d.blocks.filter((b) => b.type === "row")).toHaveLength(7 + 2);
    // The columns add up to the page width, so labels land where the sheet's die-cuts are.
    const row = d.blocks.find((b) => b.type === "row") as { cols: number[] };
    expect(row.cols.reduce((a, b) => a + b, 0)).toBeCloseTo(210, 1);
  });
  it("joins documents with page breaks", () => {
    const a = { name: "a", blocks: [{ type: "space" as const, mm: 1 }] };
    expect(joinPdf([a, a, a], "x").blocks.filter((b) => b.type === "break")).toHaveLength(2);
  });
  it("counts rent months across a year end", () => {
    expect(months("2026-04", "2027-03")).toHaveLength(12);
    expect(() => months("2026-13", "2027-01")).toThrow("2026-04");
  });
  it("blends words at their overlap", () => {
    expect(blend("coffee", "feel")).toBe("coffeel");
  });
});
