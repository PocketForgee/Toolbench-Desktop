import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { rich } from "../src/ui/rich";

const html = (s: string) => renderToStaticMarkup(<>{rich(s)}</>);

describe("super- and subscripts", () => {
  it("turns small code points into sup and sub with plain characters", () => {
    expect(html("[H⁺] and [OH⁻]")).toBe("[H<sup>+</sup>] and [OH<sup>−</sup>]");
    expect(html("CO₂ at 10⁻⁵ m²")).toBe("CO<sub>2</sub> at 10<sup>−5</sup> m<sup>2</sup>");
  });
  it("leaves text without them alone", () => {
    expect(rich("Plain text")).toBe("Plain text");
  });
});
