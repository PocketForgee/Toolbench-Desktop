// @vitest-environment happy-dom
// The pure parts of the developer studios: the playground page, flexbox CSS, bezier curves and Markdown edits.
import { describe, expect, it } from "vitest";
import { buildPage, readMessage } from "../src/studios/dev/page";
import { BOX, flexCss, ITEM, okBasis } from "../src/studios/dev/flex";
import { clampCurve, ease, parseCurve, toCss } from "../src/studios/dev/bezier";
import { headings, prefixLines, wrapSel } from "../src/studios/dev/md";

describe("playground page", () => {
  it("puts the code in order and can't be closed early by </script> or </style> in the code", () => {
    const p = buildPage({ html: "<p>hi</p>", css: "p{color:red}</style><b>", js: 'console.log("</script><img>")' });
    expect(p).toMatch(/^<!DOCTYPE html>.*<style>p\{color:red\}<\\\/style><b><\/style>.*<body><p>hi<\/p><script>/s);
    expect(p).toContain('console.log("<\\/script><img>")');
    expect(p.match(/<\/script>/g)).toHaveLength(2);
    expect(buildPage({ html: "", css: "", js: "  " })).not.toMatch(/<body><script>/);
  });
  it("accepts only console messages from the frame", () => {
    expect(readMessage({ utk: 1, t: "log", a: ["a", 1, null] })).toEqual({ t: "log", text: "a 1 null" });
    expect(readMessage({ t: "log", a: [] })).toBeNull();
    expect(readMessage("hi")).toBeNull();
    expect(readMessage({ utk: 1, t: "log", a: "x" })).toBeNull();
  });
});

describe("flexbox", () => {
  it("writes only what differs from the defaults", () => {
    expect(flexCss(BOX, [ITEM])).toBe(".container {\n  display: flex;\n  gap: 8px;\n}\n");
    const css = flexCss({ ...BOX, justify: "space-between", gap: 0 }, [ITEM, { ...ITEM, grow: 1, order: -1 }]);
    expect(css).toBe(
      ".container {\n  display: flex;\n  justify-content: space-between;\n}\n\n.item:nth-child(2) {\n  flex: 1 1 auto;\n  order: -1;\n}\n",
    );
    expect(okBasis("120px")).toBe(true);
    expect(okBasis("50%")).toBe(true);
    expect(okBasis("12;color:red")).toBe(false);
    expect(flexCss(BOX, [{ ...ITEM, basis: "bad;x" }])).toContain("flex: 0 1 auto");
  });
});

describe("bezier", () => {
  it("eases like CSS: linear is identity, ease-in starts slow", () => {
    expect(ease([0, 0, 1, 1], 0.3)).toBeCloseTo(0.3, 6);
    expect(ease([0.42, 0, 1, 1], 0.5)).toBeCloseTo(0.315, 2);
    expect(ease([0.25, 0.1, 0.25, 1], 0.5)).toBeCloseTo(0.802, 2);
    expect([ease([0.3, 2, 0.7, -1], -1), ease([0.3, 2, 0.7, -1], 2)]).toEqual([0, 1]);
  });
  it("reads, clamps and names curves", () => {
    expect(parseCurve("cubic-bezier(.17, .67, .83, .67);")).toEqual([0.17, 0.67, 0.83, 0.67]);
    expect(parseCurve("ease-out")).toEqual([0, 0, 0.58, 1]);
    expect(parseCurve("cubic-bezier(1.5, 0, 0, 1)")).toBeNull();
    expect(parseCurve("nope")).toBeNull();
    expect(clampCurve([1.23456, 5, -1, -3])).toEqual([1, 2, 0, -1]);
    expect(toCss([0.42, 0, 0.58, 1])).toBe("ease-in-out");
    expect(toCss([0.1, 0.2, 0.3, 0.4])).toBe("cubic-bezier(0.1, 0.2, 0.3, 0.4)");
  });
});

describe("markdown toolbar", () => {
  it("wraps a selection, or inserts a placeholder", () => {
    expect(wrapSel({ text: "say hi now", a: 4, b: 6 }, "**")).toEqual({ text: "say **hi** now", a: 6, b: 8 });
    expect(wrapSel({ text: "x", a: 1, b: 1 }, "*", "*", "italic")).toEqual({ text: "x*italic*", a: 2, b: 8 });
  });
  it("prefixes and un-prefixes the selected lines", () => {
    const s = { text: "a\nb\nc", a: 0, b: 3 };
    const on = prefixLines(s, "- ");
    expect(on.text).toBe("- a\n- b\nc");
    expect(prefixLines({ ...on, a: 0, b: on.b }, "- ").text).toBe("a\nb\nc");
    expect(prefixLines(s, (i) => `${i + 1}. `).text).toBe("1. a\n2. b\nc");
    expect(prefixLines({ text: "x\ny", a: 3, b: 3 }, "## ").text).toBe("x\n## y");
  });
  it("lists headings outside code blocks", () => {
    expect(headings("# A\n```\n# not\n```\n## B ##\ntext")).toEqual([
      { level: 1, text: "A" },
      { level: 2, text: "B" },
    ]);
  });
});
