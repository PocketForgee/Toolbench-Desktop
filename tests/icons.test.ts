import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { CAT_ICON, ICON } from "../src/design/icons";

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
