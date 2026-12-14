import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { CAT_ICON, ICON } from "../src/design/icons";
import { byId, catalog, groups } from "../src/core/catalog";
import { dayGroup } from "../src/core/format";
import { kindsOf, lookOf } from "../src/design/toolIcon";

describe("icon set", () => {
  it("every category maps to an existing icon", () => {
    for (const name of Object.values(CAT_ICON)) expect(ICON).toHaveProperty(name);
  });

  it("paths stay outline-only (no fills, no colours)", () => {
    fc.assert(
      fc.property(fc.constantFrom(...Object.values(ICON)), (svg) => !/fill=|stroke=|#[0-9a-f]{3,6}/i.test(svg)),
    );
  });
});

describe("tool icons", () => {
  it("every tool gets an icon from the set", () => {
    for (const t of catalog.tools) expect(ICON).toHaveProperty(lookOf(t).icon);
  });
  it("reads what a tool does from its id", () => {
    const at = (id: string) => lookOf(byId.get(id)!).icon;
    expect(at("crop-video")).toBe("crop");
    expect(at("emi-calculator")).toBe("bank");
    expect(at("video-to-mp3")).toBe("music");
    expect(at("merge-pdf")).toBe("merge");
    expect(at("qr-code-generator")).toBe("qr");
    expect(at("regex-visualizer")).toBe("regex");
  });
  it("groups with several kinds get filter chips; tiny groups don't", () => {
    expect(kindsOf(groups.Images).length).toBeGreaterThan(3);
    expect(kindsOf(groups.Travel)).toEqual([]);
  });
});

describe("Recent dividers", () => {
  const now = new Date(2026, 11, 14, 15, 0).getTime();
  it("splits by calendar day, not by 24 hours", () => {
    expect(dayGroup(new Date(2026, 11, 14, 0, 5).getTime(), now)).toBe("Today");
    expect(dayGroup(new Date(2026, 11, 13, 23, 50).getTime(), now)).toBe("Yesterday");
    expect(dayGroup(new Date(2026, 11, 10, 12).getTime(), now)).toBe("Earlier this week");
    expect(dayGroup(new Date(2026, 10, 30).getTime(), now)).toBe("Earlier");
  });
});
